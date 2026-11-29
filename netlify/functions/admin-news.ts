import type { Handler } from '@netlify/functions';
import { getAdminFromEvent } from './_lib/auth';
import { ensureSchema } from './_lib/db';
import { jsonResponse, parseJsonBody, slugify } from './_lib/http';

interface NewsPayload {
  id?: number;
  title?: string;
  slug?: string;
  excerpt?: string;
  content?: string;
  image_url?: string;
  category?: string;
  status?: 'draft' | 'published';
}

async function ensureUniqueSlug(
  db: Awaited<ReturnType<typeof ensureSchema>>,
  baseSlug: string,
  excludeId?: number
): Promise<string> {
  let candidate = baseSlug;
  let counter = 2;

  while (true) {
    const res = excludeId
      ? await db.execute({
          sql: 'SELECT id FROM news WHERE slug = ? AND id != ? LIMIT 1',
          args: [candidate, excludeId],
        })
      : await db.execute({
          sql: 'SELECT id FROM news WHERE slug = ? LIMIT 1',
          args: [candidate],
        });

    if (res.rows.length === 0) return candidate;
    candidate = `${baseSlug}-${counter}`;
    counter += 1;
  }
}

export const handler: Handler = async (event) => {
  const session = getAdminFromEvent(event);
  if (!session) {
    return jsonResponse(401, { error: 'Nicht autorisiert. Bitte anmelden.' });
  }

  try {
    const db = await ensureSchema();

    if (event.httpMethod === 'GET') {
      const result = await db.execute(
        `SELECT id, title, slug, excerpt, content, image_url, category, status, published_at, created_at, updated_at
         FROM news
         ORDER BY updated_at DESC, id DESC`
      );
      return jsonResponse(200, { items: result.rows });
    }

    if (event.httpMethod === 'POST') {
      const body = parseJsonBody<NewsPayload>(event.body);
      const title = body?.title?.trim() || '';
      const content = body?.content?.trim() || '';
      const excerpt = body?.excerpt?.trim() || null;
      const imageUrl = body?.image_url?.trim() || null;
      const category = body?.category?.trim() || 'Energieberatung';
      const status = body?.status === 'published' ? 'published' : 'draft';

      if (!title || !content) {
        return jsonResponse(400, { error: 'Titel und Inhalt sind Pflichtfelder.' });
      }

      const rawSlug = body?.slug?.trim() ? slugify(body.slug) : slugify(title);
      const uniqueSlug = await ensureUniqueSlug(db, rawSlug);
      const publishedAt = status === 'published' ? new Date().toISOString() : null;

      const insertRes = await db.execute({
        sql: `INSERT INTO news (title, slug, excerpt, content, image_url, category, status, published_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [title, uniqueSlug, excerpt, content, imageUrl, category, status, publishedAt],
      });

      const created = await db.execute({
        sql: 'SELECT * FROM news WHERE id = ? LIMIT 1',
        args: [Number(insertRes.lastInsertRowid)],
      });

      return jsonResponse(201, { item: created.rows[0] });
    }

    if (event.httpMethod === 'PUT') {
      const body = parseJsonBody<NewsPayload>(event.body);
      const id = Number(body?.id);
      if (!id || Number.isNaN(id)) {
        return jsonResponse(400, { error: 'Gültige Beitrags-ID erforderlich.' });
      }

      const existingRes = await db.execute({
        sql: 'SELECT * FROM news WHERE id = ? LIMIT 1',
        args: [id],
      });

      if (existingRes.rows.length === 0) {
        return jsonResponse(404, { error: 'Beitrag nicht gefunden.' });
      }

      const existing = existingRes.rows[0];
      const title = body?.title?.trim() || '';
      const content = body?.content?.trim() || '';
      if (!title || !content) {
        return jsonResponse(400, { error: 'Titel und Inhalt sind Pflichtfelder.' });
      }

      const excerpt = body?.excerpt?.trim() || null;
      const imageUrl = body?.image_url?.trim() || null;
      const category = body?.category?.trim() || 'Energieberatung';
      const status = body?.status === 'published' ? 'published' : 'draft';
      const rawSlug = body?.slug?.trim() ? slugify(body.slug) : slugify(title);
      const uniqueSlug = await ensureUniqueSlug(db, rawSlug, id);

      const publishedAt =
        status === 'published'
          ? existing.published_at
            ? String(existing.published_at)
            : new Date().toISOString()
          : null;

      await db.execute({
        sql: `UPDATE news
              SET title = ?, slug = ?, excerpt = ?, content = ?, image_url = ?, category = ?, status = ?, published_at = ?, updated_at = CURRENT_TIMESTAMP
              WHERE id = ?`,
        args: [title, uniqueSlug, excerpt, content, imageUrl, category, status, publishedAt, id],
      });

      const updatedRes = await db.execute({
        sql: 'SELECT * FROM news WHERE id = ? LIMIT 1',
        args: [id],
      });

      return jsonResponse(200, { item: updatedRes.rows[0] });
    }

    if (event.httpMethod === 'DELETE') {
      const queryId = event.queryStringParameters?.id;
      const body = parseJsonBody<{ id?: number }>(event.body);
      const id = Number(queryId || body?.id);

      if (!id || Number.isNaN(id)) {
        return jsonResponse(400, { error: 'Gültige Beitrags-ID erforderlich.' });
      }

      const delRes = await db.execute({
        sql: 'DELETE FROM news WHERE id = ?',
        args: [id],
      });

      if (delRes.rowsAffected === 0) {
        return jsonResponse(404, { error: 'Beitrag nicht gefunden.' });
      }

      return jsonResponse(200, { deleted: true, id });
    }

    return jsonResponse(405, { error: 'Methode nicht erlaubt.' });
  } catch (error) {
    console.error('[/api/admin-news] Fehler:', error);
    return jsonResponse(500, { error: 'Aktion konnte nicht ausgeführt werden.' });
  }
};
