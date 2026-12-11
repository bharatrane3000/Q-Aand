import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { isLocalBackendMode, isSupabaseConfigured } from '@globalqa/supabase';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/local-backend/token';

const PROTECTED_PREFIXES = ['/ask', '/settings', '/notifications', '/messages', '/saved', '/admin'];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE)) {
    const authHeader = request.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : request.cookies.get(SESSION_COOKIE_NAME)?.value;
    const claims = await verifySessionToken(token);

    if (isProtected && !claims) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }

    if (pathname.startsWith('/admin') && claims) {
      const bootstrapEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
      const isBootstrapAdmin =
        Boolean(bootstrapEmail) && claims.email.toLowerCase() === bootstrapEmail;
      if (claims.role !== 'admin' && claims.role !== 'moderator' && !isBootstrapAdmin) {
        const homeUrl = request.nextUrl.clone();
        homeUrl.pathname = '/feed';
        return NextResponse.redirect(homeUrl);
      }
    }

    return response;
  }

  if (
    !isSupabaseConfigured(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    )
  ) {
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith('/admin') && user) {
    const { data: userRecord } = await supabase
      .from('users')
      .select('role, account_status')
      .eq('id', user.id)
      .maybeSingle();

    const bootstrapEmail = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
    const isBootstrapAdmin =
      Boolean(bootstrapEmail) &&
      user.email?.toLowerCase() === bootstrapEmail &&
      Boolean(user.email_confirmed_at);

    if (
      !userRecord ||
      userRecord.account_status !== 'active' ||
      (userRecord.role !== 'admin' && userRecord.role !== 'moderator' && !isBootstrapAdmin)
    ) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = '/feed';
      return NextResponse.redirect(homeUrl);
    }
  }

  return response;
}
