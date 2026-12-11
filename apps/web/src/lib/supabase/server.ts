import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import {
  createServiceRoleClient,
  isLocalBackendMode,
  isSupabaseConfigured,
} from '@globalqa/supabase';
import type { DbUser, Profile } from '@globalqa/shared';
import { extractTokenFromRequest } from '@/lib/local-backend/request-actor';
import { createServerLocalClient } from '@/lib/local-backend/server-transport';
import { verifySessionToken } from '@/lib/local-backend/token';

export function isServerSupabaseConfigured(): boolean {
  if (isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE)) {
    return true;
  }
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export async function createServerSupabaseClient() {
  if (isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE)) {
    const token = await extractTokenFromRequest();
    const claims = await verifySessionToken(token);
    return createServerLocalClient({
      userId: claims?.sub ?? null,
      token: claims ? token : null,
      isAdmin: false,
    });
  }

  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://placeholder.supabase.co';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'placeholder-anon-key';

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called inside Server Component where mutating cookies is a no-op
        }
      },
    },
  });
}

export function hasServiceRoleKeyConfigured(): boolean {
  if (isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE)) {
    return true;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(url && serviceKey && !serviceKey.includes('your-supabase'));
}

export function createAdminClient() {
  if (isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE)) {
    return createServerLocalClient({ userId: null, isAdmin: true });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey || serviceKey.includes('your-supabase')) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured on the server.');
  }
  return createServiceRoleClient(url, serviceKey);
}

export async function getServerUserContext(): Promise<{
  user: DbUser | null;
  profile: Profile | null;
  configured: boolean;
}> {
  if (!isServerSupabaseConfigured()) {
    return { user: null, profile: null, configured: false };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      return { user: null, profile: null, configured: true };
    }

    const [{ data: dbUser }, { data: profile }] = await Promise.all([
      supabase.from('users').select('*').eq('id', authUser.id).maybeSingle(),
      supabase.from('profiles').select('*').eq('id', authUser.id).maybeSingle(),
    ]);

    let typedUser = (dbUser as DbUser | null) ?? null;

    // Secure server-only admin bootstrap: promotes verified email matching ADMIN_BOOTSTRAP_EMAIL
    const bootstrapEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
    const canBootstrap =
      isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE) ||
      (Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY) &&
        !process.env.SUPABASE_SERVICE_ROLE_KEY!.includes('your-supabase'));

    if (
      bootstrapEmail &&
      canBootstrap &&
      authUser.email &&
      authUser.email.toLowerCase() === bootstrapEmail &&
      authUser.email_confirmed_at &&
      typedUser &&
      typedUser.role !== 'admin'
    ) {
      try {
        const admin = createAdminClient();
        const { data: promoted } = await admin
          .from('users')
          .update({ role: 'admin' })
          .eq('id', authUser.id)
          .select('*')
          .maybeSingle();

        if (promoted) {
          typedUser = promoted as DbUser;
          await admin.from('moderation_logs').insert({
            actor_id: authUser.id,
            action: 'admin_bootstrap_promoted',
            target_type: 'user',
            target_id: authUser.id,
            reason: 'Promoted via verified ADMIN_BOOTSTRAP_EMAIL configuration',
          });
        }
      } catch {
        // Ignore bootstrap failures cleanly so normal page load continues
      }
    }

    return {
      user: typedUser,
      profile: (profile as Profile | null) ?? null,
      configured: true,
    };
  } catch {
    return { user: null, profile: null, configured: true };
  }
}
