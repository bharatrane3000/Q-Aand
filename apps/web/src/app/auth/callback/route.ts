import { NextRequest, NextResponse } from 'next/server';
import { isLocalBackendMode } from '@globalqa/supabase';
import { localExchangeResetCode } from '@/lib/local-backend/auth';
import { applySessionCookie } from '@/lib/local-backend/request-actor';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/feed';

  if (code) {
    if (isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE)) {
      try {
        const result = await localExchangeResetCode(code);
        const res = NextResponse.redirect(`${origin}${next}`);
        if (result.session) {
          applySessionCookie(res, result.session.access_token, {
            url: request.url,
            proto: request.headers.get('x-forwarded-proto'),
          });
        }
        return res;
      } catch {
        return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
      }
    }

    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
