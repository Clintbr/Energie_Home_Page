import type { Handler } from '@netlify/functions';
import { ensureSchema } from './_lib/db';
import { jsonResponse } from './_lib/http';

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return jsonResponse(405, { error: 'Methode nicht erlaubt.' });
  }

  try {
    const db = await ensureSchema();
    const slug = event.queryStringParameters?.slug?.trim();
    const category = event.queryStringParameters?.category?.trim();

    if (slug) {
      const result = await db.execute({
        sql: `SELECT id, title, slug, excerpt, content, image_url, category, status, published_at, created_at, updated_at
              FROM news
              WHERE slug = ? AND status = 'published'
              LIMIT 1`,
        args: [slug],
      });

      if (result.rows.length === 0) {
        return jsonResponse(404, { error: 'Beitrag nicht gefunden.' });
      }
      return jsonResponse(200, { item: result.rows[0] });
    }

    if (category && category !== 'all') {
      const result = await db.execute({
        sql: `SELECT id, title, slug, excerpt, content, image_url, category, status, published_at, created_at, updated_at
              FROM news
              WHERE status = 'published' AND category = ?
              ORDER BY COALESCE(published_at, created_at) DESC, id DESC`,
        args: [category],
      });
      return jsonResponse(200, { items: result.rows });
    }

    const result = await db.execute(
      `SELECT id, title, slug, excerpt, content, image_url, category, status, published_at, created_at, updated_at
       FROM news
       WHERE status = 'published'
       ORDER BY COALESCE(published_at, created_at) DESC, id DESC`
    );

    return jsonResponse(200, { items: result.rows });
  } catch (error) {
    console.error('[GET /api/news] Fehler:', error);
    return jsonResponse(500, { error: 'Beiträge konnten nicht geladen werden.' });
  }
};
