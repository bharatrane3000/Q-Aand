import { createBrowserClient } from '@supabase/ssr';
import {
  createHttpLocalTransport,
  createLocalBackendClient,
  isLocalBackendMode,
  isSupabaseConfigured,
} from '@globalqa/supabase';
import type { SupabaseClient } from '@supabase/supabase-js';

let cachedLocalBrowserClient: SupabaseClient | null = null;

export function isWebSupabaseConfigured(): boolean {
  if (isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE)) {
    return true;
  }
  return isSupabaseConfigured(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function createWebBrowserClient(): SupabaseClient {
  if (isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE)) {
    if (!cachedLocalBrowserClient) {
      cachedLocalBrowserClient = createLocalBackendClient(createHttpLocalTransport(''));
    }
    return cachedLocalBrowserClient;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://placeholder.supabase.co';
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? 'placeholder-anon-key';
  return createBrowserClient(url, key);
}
