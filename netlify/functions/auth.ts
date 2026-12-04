import type { Handler } from '@netlify/functions';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSessionToken,
  generateResetToken,
  getAdminFromEvent,
  hashPassword,
  hashResetToken,
  validateStrongPassword,
  verifyPassword,
} from './_lib/auth';
import { ensureSchema } from './_lib/db';
import { jsonResponse, parseJsonBody } from './_lib/http';
import { sendPasswordResetEmail } from './_lib/mailer';

interface AuthBody {
  action?: string;
  email?: string;
  password?: string;
  currentPassword?: string;
  newPassword?: string;
  token?: string;
}

function resolveOrigin(headers: Record<string, string | undefined>): string {
  const siteUrl = process.env.URL?.trim();
  if (siteUrl) return siteUrl.replace(/\/+$/, '');
  const proto = headers['x-forwarded-proto'] || 'https';
  const host = headers['x-forwarded-host'] || headers.host || 'proenergie360.de';
  return `${proto}://${host}`;
}

export const handler: Handler = async (event) => {
  try {
    const db = await ensureSchema();

    if (event.httpMethod === 'GET') {
      const adminCountRes = await db.execute('SELECT COUNT(*) AS count FROM admins');
      const hasAdmin = Number(adminCountRes.rows[0]?.count ?? 0) > 0;
      const session = getAdminFromEvent(event);

      if (!session) {
        return jsonResponse(200, {
          authenticated: false,
          hasAdmin,
          admin: null,
        });
      }

      const adminRes = await db.execute({
        sql: 'SELECT id, email FROM admins WHERE id = ? LIMIT 1',
        args: [session.sub],
      });

      if (adminRes.rows.length === 0) {
        return jsonResponse(
          200,
          { authenticated: false, hasAdmin, admin: null },
          { 'Set-Cookie': buildClearSessionCookie(event) }
        );
      }

      return jsonResponse(200, {
        authenticated: true,
        hasAdmin,
        admin: {
          id: Number(adminRes.rows[0].id),
          email: String(adminRes.rows[0].email),
        },
      });
    }

    if (event.httpMethod !== 'POST') {
      return jsonResponse(405, { error: 'Methode nicht erlaubt.' });
    }

    const body = parseJsonBody<AuthBody>(event.body);
    if (!body?.action) {
      return jsonResponse(400, { error: 'Ungültige Anfrage.' });
    }

    switch (body.action) {
      case 'setup': {
        const countRes = await db.execute('SELECT COUNT(*) AS count FROM admins');
        if (Number(countRes.rows[0]?.count ?? 0) > 0) {
          return jsonResponse(403, { error: 'Es existiert bereits ein Admin-Account.' });
        }

        const email = body.email?.trim().toLowerCase() || '';
        const password = body.password || '';

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return jsonResponse(400, { error: 'Bitte geben Sie eine gültige E-Mail-Adresse ein.' });
        }

        const passwordErr = validateStrongPassword(password);
        if (passwordErr) {
          return jsonResponse(400, { error: passwordErr });
        }

        const passwordHash = hashPassword(password);
        const insertRes = await db.execute({
          sql: 'INSERT INTO admins (email, password_hash) VALUES (?, ?)',
          args: [email, passwordHash],
        });

        const adminId = Number(insertRes.lastInsertRowid);
        const token = createSessionToken(adminId, email);
        return jsonResponse(
          201,
          {
            authenticated: true,
            admin: { id: adminId, email },
          },
          { 'Set-Cookie': buildSessionCookie(token, event) }
        );
      }

      case 'login': {
        const email = body.email?.trim().toLowerCase() || '';
        const password = body.password || '';

        if (!email || !password) {
          return jsonResponse(400, { error: 'Bitte E-Mail und Passwort eingeben.' });
        }

        const adminRes = await db.execute({
          sql: 'SELECT id, email, password_hash FROM admins WHERE email = ? LIMIT 1',
          args: [email],
        });

        if (adminRes.rows.length === 0) {
          return jsonResponse(401, { error: 'Ungültige Zugangsdaten.' });
        }

        const row = adminRes.rows[0];
        const valid = verifyPassword(password, String(row.password_hash));
        if (!valid) {
          return jsonResponse(401, { error: 'Ungültige Zugangsdaten.' });
        }

        const adminId = Number(row.id);
        const adminEmail = String(row.email);
        const token = createSessionToken(adminId, adminEmail);

        return jsonResponse(
          200,
          {
            authenticated: true,
            admin: { id: adminId, email: adminEmail },
          },
          { 'Set-Cookie': buildSessionCookie(token, event) }
        );
      }

      case 'logout': {
        return jsonResponse(
          200,
          { authenticated: false },
          { 'Set-Cookie': buildClearSessionCookie(event) }
        );
      }

      case 'forgot-password': {
        const email = body.email?.trim().toLowerCase() || '';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return jsonResponse(400, { error: 'Bitte geben Sie eine gültige E-Mail-Adresse ein.' });
        }

        const adminRes = await db.execute({
          sql: 'SELECT id, email FROM admins WHERE email = ? LIMIT 1',
          args: [email],
        });

        if (adminRes.rows.length > 0) {
          const adminId = Number(adminRes.rows[0].id);
          const { rawToken, tokenHash } = generateResetToken();
          const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

          await db.execute({
            sql: 'DELETE FROM password_resets WHERE admin_id = ? AND used = 0',
            args: [adminId],
          });

          await db.execute({
            sql: 'INSERT INTO password_resets (admin_id, token_hash, expires_at) VALUES (?, ?, ?)',
            args: [adminId, tokenHash, expiresAt],
          });

          const origin = resolveOrigin(event.headers);
          const resetUrl = `${origin}/admin?reset_token=${encodeURIComponent(rawToken)}`;

          try {
            await sendPasswordResetEmail(String(adminRes.rows[0].email), resetUrl);
          } catch (mailError) {
            console.error('[forgot-password] Versandfehler:', mailError);
          }
        }

        return jsonResponse(200, {
          message:
            'Falls ein Admin-Account mit dieser E-Mail existiert, wurde ein Link zum Zurücksetzen gesendet.',
        });
      }

      case 'reset-password': {
        const rawToken = body.token?.trim() || '';
        const newPassword = body.newPassword || '';

        if (!rawToken) {
          return jsonResponse(400, { error: 'Fehlender Reset-Token.' });
        }

        const passwordErr = validateStrongPassword(newPassword);
        if (passwordErr) {
          return jsonResponse(400, { error: passwordErr });
        }

        const tokenHash = hashResetToken(rawToken);
        const resetRes = await db.execute({
          sql: `SELECT pr.id, pr.admin_id, pr.expires_at, pr.used
                FROM password_resets pr
                WHERE pr.token_hash = ?
                LIMIT 1`,
          args: [tokenHash],
        });

        if (resetRes.rows.length === 0) {
          return jsonResponse(400, { error: 'Der Reset-Link ist ungültig.' });
        }

        const resetRow = resetRes.rows[0];
        if (Number(resetRow.used) === 1) {
          return jsonResponse(400, { error: 'Dieser Reset-Link wurde bereits verwendet.' });
        }

        if (new Date(String(resetRow.expires_at)).getTime() < Date.now()) {
          return jsonResponse(400, { error: 'Dieser Reset-Link ist abgelaufen.' });
        }

        const newHash = hashPassword(newPassword);
        await db.batch(
          [
            {
              sql: 'UPDATE admins SET password_hash = ? WHERE id = ?',
              args: [newHash, Number(resetRow.admin_id)],
            },
            {
              sql: 'UPDATE password_resets SET used = 1 WHERE id = ?',
              args: [Number(resetRow.id)],
            },
          ],
          'write'
        );

        return jsonResponse(200, {
          message: 'Passwort erfolgreich zurückgesetzt. Sie können sich jetzt anmelden.',
        });
      }

      case 'change-password': {
        const session = getAdminFromEvent(event);
        if (!session) {
          return jsonResponse(401, { error: 'Nicht autorisiert.' });
        }

        const currentPassword = body.currentPassword || '';
        const newPassword = body.newPassword || '';

        const passwordErr = validateStrongPassword(newPassword);
        if (passwordErr) {
          return jsonResponse(400, { error: passwordErr });
        }

        const adminRes = await db.execute({
          sql: 'SELECT id, password_hash FROM admins WHERE id = ? LIMIT 1',
          args: [session.sub],
        });

        if (adminRes.rows.length === 0) {
          return jsonResponse(401, { error: 'Account nicht gefunden.' });
        }

        const valid = verifyPassword(currentPassword, String(adminRes.rows[0].password_hash));
        if (!valid) {
          return jsonResponse(401, { error: 'Das aktuelle Passwort ist falsch.' });
        }

        const newHash = hashPassword(newPassword);
        await db.execute({
          sql: 'UPDATE admins SET password_hash = ? WHERE id = ?',
          args: [newHash, session.sub],
        });

        return jsonResponse(200, { message: 'Passwort erfolgreich geändert.' });
      }

      default:
        return jsonResponse(400, { error: 'Unbekannte Aktion.' });
    }
  } catch (error) {
    console.error('[/api/auth] Fehler:', error);
    return jsonResponse(500, { error: 'Interner Serverfehler bei der Authentifizierung.' });
  }
};
