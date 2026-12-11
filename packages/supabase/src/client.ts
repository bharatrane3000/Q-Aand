import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnvConfig {
  url: string;
  anonKey: string;
}

export function isLocalBackendMode(mode?: string | null): boolean {
  return (mode ?? '').trim().toLowerCase() === 'local';
}

export function isSupabaseConfigured(url?: string | null, key?: string | null): boolean {
  return Boolean(
    url &&
      key &&
      url.startsWith('http') &&
      !url.includes('your-project-ref') &&
      !key.includes('your-supabase')
  );
}

export function createBrowserClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

export function createServiceRoleClient(url: string, serviceRoleKey: string): SupabaseClient {
  if ('window' in globalThis && typeof (globalThis as Record<string, unknown>).window !== 'undefined') {
    throw new Error('SECURITY ERROR: Service role client must NEVER be instantiated in browser code.');
  }
  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
