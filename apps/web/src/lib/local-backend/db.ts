import fs from 'node:fs';
import path from 'node:path';
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

interface GlobalDbState {
  __globalqaPglite?: PGlite;
  __globalqaPgliteInit?: Promise<PGlite>;
  __globalqaDbLock?: Promise<void>;
}

const g = globalThis as unknown as GlobalDbState;

export function resolveProjectRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, 'supabase', 'migrations', '0001_extensions_and_enums.sql'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

export function getLocalDataDir(): string {
  const custom = process.env.LOCAL_DATA_DIR?.trim();
  const root = custom ? path.resolve(custom) : path.join(resolveProjectRoot(), 'data');
  fs.mkdirSync(root, { recursive: true });
  return root;
}

async function bootstrapAndMigrate(db: PGlite): Promise<void> {
  await db.exec(`
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE IF NOT EXISTS auth.users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      email_confirmed_at TIMESTAMPTZ,
      last_sign_in_at TIMESTAMPTZ,
      raw_user_meta_data JSONB DEFAULT '{}'::jsonb,
      encrypted_password TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS auth.password_resets (
      token TEXT PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID
    LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
    $$;

    DO $$ BEGIN
      CREATE ROLE authenticated NOLOGIN;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    DO $$ BEGIN
      CREATE ROLE anon NOLOGIN;
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    CREATE TABLE IF NOT EXISTS public._local_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  // Add missing columns safely if upgrading an existing local data/pgdata
  await db.exec(`
    ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS encrypted_password TEXT;
    ALTER TABLE auth.users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
  `);

  const migrationsDir = path.join(resolveProjectRoot(), 'supabase', 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedRes = await db.query<{ name: string }>('SELECT name FROM public._local_migrations');
  const applied = new Set(appliedRes.rows.map((r) => r.name));

  let newlyApplied = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await db.exec(sql);
    await db.query('INSERT INTO public._local_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING', [
      file,
    ]);
    newlyApplied++;
  }

  if (newlyApplied > 0 || applied.size === 0) {
    await db.exec(`
      GRANT USAGE ON SCHEMA public TO anon, authenticated;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
      GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;
    `);
  }
}

export async function getLocalDb(): Promise<PGlite> {
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    throw new Error('Local PostgreSQL cannot be opened during Next.js build phase.');
  }

  if (g.__globalqaPglite) return g.__globalqaPglite;
  if (!g.__globalqaPgliteInit) {
    g.__globalqaPgliteInit = (async () => {
      const pgDataDir = path.join(getLocalDataDir(), 'pgdata');
      fs.mkdirSync(pgDataDir, { recursive: true });
      const db = new PGlite(pgDataDir, {
        extensions: { pgcrypto, pg_trgm },
      });
      await bootstrapAndMigrate(db);
      g.__globalqaPglite = db;
      return db;
    })().catch((err) => {
      g.__globalqaPgliteInit = undefined;
      throw err;
    });
  }
  return g.__globalqaPgliteInit;
}

function enqueueDbWork<T>(task: () => Promise<T>): Promise<T> {
  const previous = g.__globalqaDbLock ?? Promise.resolve();
  const run = previous.then(task, task);
  g.__globalqaDbLock = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export interface DbActorContext {
  userId: string | null;
  isAdmin?: boolean;
}

export async function runAsActor<T>(
  actor: DbActorContext,
  fn: (tx: Transaction) => Promise<T>
): Promise<T> {
  const db = await getLocalDb();
  return enqueueDbWork(() =>
    db.transaction(async (tx) => {
      await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [
        actor.userId ?? '',
      ]);
      if (!actor.isAdmin) {
        await tx.exec(actor.userId ? 'SET LOCAL ROLE authenticated;' : 'SET LOCAL ROLE anon;');
      }
      return fn(tx);
    })
  );
}
