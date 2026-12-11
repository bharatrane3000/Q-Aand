import crypto from 'node:crypto';
import type { Transaction } from '@electric-sql/pglite';
import { getLocalDb, runAsActor } from './db';
import { signSessionToken, verifySessionToken, type SessionJwtPayload } from './token';

export interface LocalAuthUser {
  id: string;
  email: string;
  email_confirmed_at: string | null;
  user_metadata: Record<string, unknown>;
  created_at: string;
}

export interface LocalAuthResult {
  user: LocalAuthUser | null;
  session: {
    access_token: string;
    token_type: 'bearer';
    user: LocalAuthUser;
  } | null;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const parts = stored.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function toAuthUser(row: {
  id: string;
  email: string;
  email_confirmed_at: string | null;
  raw_user_meta_data: Record<string, unknown> | null;
  created_at: string;
}): LocalAuthUser {
  return {
    id: row.id,
    email: row.email,
    email_confirmed_at: row.email_confirmed_at,
    user_metadata: row.raw_user_meta_data ?? {},
    created_at: row.created_at,
  };
}

async function syncBootstrapAdmin(
  tx: Transaction,
  userId: string,
  email: string
): Promise<'user' | 'moderator' | 'admin'> {
  const roleRes = await tx.query<{ role: 'user' | 'moderator' | 'admin' }>(
    'SELECT role FROM public.users WHERE id = $1',
    [userId]
  );
  let role = roleRes.rows[0]?.role ?? 'user';

  const bootstrapEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  if (bootstrapEmail && email.toLowerCase() === bootstrapEmail && role !== 'admin') {
    await tx.query("UPDATE public.users SET role = 'admin' WHERE id = $1", [userId]);
    await tx.query(
      `INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason)
       VALUES ($1, 'admin_bootstrap_promoted', 'user', $1, 'Automatic server-side bootstrap promotion for configured admin email')`,
      [userId]
    );
    role = 'admin';
  }
  return role;
}

export async function localSignUp(params: {
  email: string;
  password: string;
  data?: Record<string, unknown>;
}): Promise<LocalAuthResult> {
  const email = params.email.trim().toLowerCase();
  const meta = params.data ?? {};
  const username = String(meta.username ?? email.split('@')[0] ?? 'member')
    .trim()
    .toLowerCase();

  const created = await runAsActor({ userId: null, isAdmin: true }, async (tx) => {
    const existingEmail = await tx.query<{ id: string }>(
      'SELECT id FROM auth.users WHERE LOWER(email) = LOWER($1)',
      [email]
    );
    if (existingEmail.rows.length > 0) {
      throw new Error('An account with this email already exists.');
    }

    const existingUsername = await tx.query<{ id: string }>(
      'SELECT id FROM public.profiles WHERE LOWER(username) = LOWER($1)',
      [username]
    );
    if (existingUsername.rows.length > 0) {
      throw new Error('That username is already taken. Please choose another.');
    }

    const userId = crypto.randomUUID();
    const passwordHash = hashPassword(params.password);

    const inserted = await tx.query<{
      id: string;
      email: string;
      email_confirmed_at: string | null;
      raw_user_meta_data: Record<string, unknown> | null;
      created_at: string;
    }>(
      `INSERT INTO auth.users (id, email, email_confirmed_at, last_sign_in_at, raw_user_meta_data, encrypted_password)
       VALUES ($1, $2, NOW(), NOW(), $3::jsonb, $4)
       RETURNING id, email, email_confirmed_at::text, raw_user_meta_data, created_at::text`,
      [userId, email, JSON.stringify({ ...meta, username }), passwordHash]
    );

    const authUser = toAuthUser(inserted.rows[0]);
    const role = await syncBootstrapAdmin(tx, authUser.id, authUser.email);
    return { authUser, role };
  });

  const token = await signSessionToken({
    sub: created.authUser.id,
    email: created.authUser.email,
    role: created.role,
  });

  return {
    user: created.authUser,
    session: {
      access_token: token,
      token_type: 'bearer',
      user: created.authUser,
    },
  };
}

export async function localSignInWithPassword(params: {
  email: string;
  password: string;
}): Promise<LocalAuthResult> {
  const email = params.email.trim().toLowerCase();

  const authed = await runAsActor({ userId: null, isAdmin: true }, async (tx) => {
    const res = await tx.query<{
      id: string;
      email: string;
      email_confirmed_at: string | null;
      raw_user_meta_data: Record<string, unknown> | null;
      encrypted_password: string | null;
      created_at: string;
    }>(
      `SELECT id, email, email_confirmed_at::text, raw_user_meta_data, encrypted_password, created_at::text
       FROM auth.users WHERE LOWER(email) = LOWER($1)`,
      [email]
    );
    const row = res.rows[0];
    if (!row || !verifyPassword(params.password, row.encrypted_password)) {
      throw new Error('Invalid email or password.');
    }

    const statusRes = await tx.query<{ account_status: string }>(
      'SELECT account_status FROM public.users WHERE id = $1',
      [row.id]
    );
    if (statusRes.rows[0]?.account_status === 'banned') {
      throw new Error('This account has been banned by moderation.');
    }

    await tx.query('UPDATE auth.users SET last_sign_in_at = NOW() WHERE id = $1', [row.id]);
    const authUser = toAuthUser(row);
    const role = await syncBootstrapAdmin(tx, authUser.id, authUser.email);
    return { authUser, role };
  });

  const token = await signSessionToken({
    sub: authed.authUser.id,
    email: authed.authUser.email,
    role: authed.role,
  });

  return {
    user: authed.authUser,
    session: {
      access_token: token,
      token_type: 'bearer',
      user: authed.authUser,
    },
  };
}

export async function localGetUserByToken(token?: string | null): Promise<{
  user: LocalAuthUser | null;
  claims: SessionJwtPayload | null;
}> {
  const claims = await verifySessionToken(token);
  if (!claims) return { user: null, claims: null };

  const user = await runAsActor({ userId: null, isAdmin: true }, async (tx) => {
    const res = await tx.query<{
      id: string;
      email: string;
      email_confirmed_at: string | null;
      raw_user_meta_data: Record<string, unknown> | null;
      created_at: string;
    }>(
      `SELECT id, email, email_confirmed_at::text, raw_user_meta_data, created_at::text
       FROM auth.users WHERE id = $1`,
      [claims.sub]
    );
    return res.rows[0] ? toAuthUser(res.rows[0]) : null;
  });

  return { user, claims: user ? claims : null };
}

export async function localUpdateUser(
  userId: string,
  attrs: { data?: Record<string, unknown>; password?: string }
): Promise<LocalAuthResult> {
  const updated = await runAsActor({ userId: null, isAdmin: true }, async (tx) => {
    if (attrs.password) {
      if (attrs.password.length < 8) {
        throw new Error('Password must be at least 8 characters.');
      }
      await tx.query('UPDATE auth.users SET encrypted_password = $1 WHERE id = $2', [
        hashPassword(attrs.password),
        userId,
      ]);
    }
    if (attrs.data) {
      await tx.query(
        'UPDATE auth.users SET raw_user_meta_data = COALESCE(raw_user_meta_data, \'{}\'::jsonb) || $1::jsonb WHERE id = $2',
        [JSON.stringify(attrs.data), userId]
      );
    }

    const res = await tx.query<{
      id: string;
      email: string;
      email_confirmed_at: string | null;
      raw_user_meta_data: Record<string, unknown> | null;
      created_at: string;
    }>(
      `SELECT id, email, email_confirmed_at::text, raw_user_meta_data, created_at::text
       FROM auth.users WHERE id = $1`,
      [userId]
    );
    if (!res.rows[0]) throw new Error('User not found.');
    const roleRes = await tx.query<{ role: 'user' | 'moderator' | 'admin' }>(
      'SELECT role FROM public.users WHERE id = $1',
      [userId]
    );
    return { authUser: toAuthUser(res.rows[0]), role: roleRes.rows[0]?.role ?? 'user' };
  });

  const token = await signSessionToken({
    sub: updated.authUser.id,
    email: updated.authUser.email,
    role: updated.role,
  });

  return {
    user: updated.authUser,
    session: {
      access_token: token,
      token_type: 'bearer',
      user: updated.authUser,
    },
  };
}

export async function localResetPasswordRequest(emailInput: string): Promise<{
  resetUrlPath: string | null;
}> {
  const email = emailInput.trim().toLowerCase();
  const db = await getLocalDb();
  const res = await db.query<{ id: string }>('SELECT id FROM auth.users WHERE LOWER(email) = LOWER($1)', [
    email,
  ]);
  if (!res.rows[0]) {
    // Do not leak whether email exists
    return { resetUrlPath: null };
  }
  const token = crypto.randomBytes(24).toString('hex');
  await db.query(
    `INSERT INTO auth.password_resets (token, user_id, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
    [token, res.rows[0].id]
  );
  return { resetUrlPath: `/auth/callback?code=${token}&next=/reset-password` };
}

export async function localExchangeResetCode(code: string): Promise<LocalAuthResult> {
  const authed = await runAsActor({ userId: null, isAdmin: true }, async (tx) => {
    const res = await tx.query<{
      id: string;
      email: string;
      email_confirmed_at: string | null;
      raw_user_meta_data: Record<string, unknown> | null;
      created_at: string;
    }>(
      `SELECT u.id, u.email, u.email_confirmed_at::text, u.raw_user_meta_data, u.created_at::text
       FROM auth.password_resets pr
       JOIN auth.users u ON u.id = pr.user_id
       WHERE pr.token = $1 AND pr.expires_at > NOW()`,
      [code]
    );
    if (!res.rows[0]) {
      throw new Error('Recovery link is invalid or expired.');
    }
    await tx.query('DELETE FROM auth.password_resets WHERE token = $1', [code]);
    const roleRes = await tx.query<{ role: 'user' | 'moderator' | 'admin' }>(
      'SELECT role FROM public.users WHERE id = $1',
      [res.rows[0].id]
    );
    return { authUser: toAuthUser(res.rows[0]), role: roleRes.rows[0]?.role ?? 'user' };
  });

  const token = await signSessionToken({
    sub: authed.authUser.id,
    email: authed.authUser.email,
    role: authed.role,
  });

  return {
    user: authed.authUser,
    session: {
      access_token: token,
      token_type: 'bearer',
      user: authed.authUser,
    },
  };
}

export async function localDeleteUserAdmin(
  userId: string
): Promise<{ data: unknown; error: { message: string } | null }> {
  try {
    await runAsActor({ userId: null, isAdmin: true }, async (tx) => {
      await tx.query('DELETE FROM auth.users WHERE id = $1', [userId]);
    });
    return { data: null, error: null };
  } catch (err) {
    return { data: null, error: { message: err instanceof Error ? err.message : 'Delete failed' } };
  }
}
