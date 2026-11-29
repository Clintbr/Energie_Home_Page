// Turso wird aus Netlify Functions ausschließlich über das Netzwerk angesprochen.
// Der Web-Client vermeidet die native SQLite-Abhängigkeit, die im Function-Bundle
// sonst als @libsql/linux-x64-gnu zur Laufzeit fehlen kann.
import { createClient, type Client } from '@libsql/client/web';
import { hashPassword, validateStrongPassword } from './auth';

let clientInstance: Client | null = null;
let schemaInitialized = false;

export function getDb(): Client {
  if (clientInstance) return clientInstance;

  const url = process.env.TURSO_DATABASE_URL?.trim();
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (!url) {
    throw new Error('TURSO_DATABASE_URL ist nicht konfiguriert.');
  }

  clientInstance = createClient({
    url,
    authToken: authToken || undefined,
  });

  return clientInstance;
}

export async function ensureSchema(): Promise<Client> {
  const db = getDb();
  if (schemaInitialized) return db;

  await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS admins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE TABLE IF NOT EXISTS news (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        excerpt TEXT,
        content TEXT NOT NULL,
        image_url TEXT,
        category TEXT,
        status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'published')),
        published_at TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE INDEX IF NOT EXISTS idx_news_status ON news(status)`,
      `CREATE INDEX IF NOT EXISTS idx_news_published_at ON news(published_at)`,
      `CREATE TABLE IF NOT EXISTS password_resets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        admin_id INTEGER NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used INTEGER NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
      )`,
    ],
    'write'
  );

  await seedInitialAdminIfConfigured(db);
  schemaInitialized = true;
  return db;
}

async function seedInitialAdminIfConfigured(db: Client): Promise<void> {
  const initialEmail = process.env.ADMIN_INITIAL_EMAIL?.trim().toLowerCase();
  const initialPassword = process.env.ADMIN_INITIAL_PASSWORD;

  if (!initialEmail || !initialPassword) return;

  const existing = await db.execute('SELECT COUNT(*) AS count FROM admins');
  const count = Number(existing.rows[0]?.count ?? 0);
  if (count > 0) return;

  const passwordError = validateStrongPassword(initialPassword);
  if (passwordError) {
    console.warn(`[Admin Seed] ADMIN_INITIAL_PASSWORD erfüllt Anforderungen nicht: ${passwordError}`);
    return;
  }

  const passwordHash = hashPassword(initialPassword);
  await db.execute({
    sql: 'INSERT INTO admins (email, password_hash) VALUES (?, ?)',
    args: [initialEmail, passwordHash],
  });
}
