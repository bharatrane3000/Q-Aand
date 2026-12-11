import { NextRequest, NextResponse } from 'next/server';
import {
  localExchangeResetCode,
  localGetUserByToken,
  localResetPasswordRequest,
  localSignInWithPassword,
  localSignUp,
  localUpdateUser,
} from '@/lib/local-backend/auth';
import {
  applySessionCookie,
  clearSessionCookie,
  resolveHttpActor,
} from '@/lib/local-backend/request-actor';
import { verifySessionToken } from '@/lib/local-backend/token';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? '');
    const proto = request.headers.get('x-forwarded-proto');

    if (action === 'getUser' || action === 'getSession') {
      const actor = await resolveHttpActor(request);
      if (!actor.token) {
        return NextResponse.json({ data: { user: null, session: null }, error: null });
      }
      const { user } = await localGetUserByToken(actor.token);
      if (!user) {
        return NextResponse.json({ data: { user: null, session: null }, error: null });
      }
      return NextResponse.json({
        data: {
          user,
          session: { access_token: actor.token, token_type: 'bearer', user },
        },
        error: null,
      });
    }

    if (action === 'signUp') {
      const options = (body.options as Record<string, unknown> | undefined) ?? {};
      const result = await localSignUp({
        email: String(body.email ?? ''),
        password: String(body.password ?? ''),
        data: (options.data as Record<string, unknown> | undefined) ?? {},
      });
      const res = NextResponse.json({ data: result, error: null });
      if (result.session) {
        applySessionCookie(res, result.session.access_token, { url: request.url, proto });
      }
      return res;
    }

    if (action === 'signInWithPassword') {
      const result = await localSignInWithPassword({
        email: String(body.email ?? ''),
        password: String(body.password ?? ''),
      });
      const res = NextResponse.json({ data: result, error: null });
      if (result.session) {
        applySessionCookie(res, result.session.access_token, { url: request.url, proto });
      }
      return res;
    }

    if (action === 'signOut') {
      const res = NextResponse.json({ data: {}, error: null });
      clearSessionCookie(res);
      return res;
    }

    if (action === 'updateUser') {
      const actor = await resolveHttpActor(request);
      if (!actor.userId) {
        return NextResponse.json(
          { data: {}, error: { message: 'Authentication required' } },
          { status: 401 }
        );
      }
      const result = await localUpdateUser(actor.userId, {
        data: body.data as Record<string, unknown> | undefined,
        password: typeof body.password === 'string' ? body.password : undefined,
      });
      const res = NextResponse.json({ data: result, error: null });
      if (result.session) {
        applySessionCookie(res, result.session.access_token, { url: request.url, proto });
      }
      return res;
    }

    if (action === 'resetPasswordForEmail') {
      const { resetUrlPath } = await localResetPasswordRequest(String(body.email ?? ''));
      if (resetUrlPath) {
        console.log(`[Local Auth Password Reset Link] ${resetUrlPath}`);
      }
      return NextResponse.json({ data: { ok: true }, error: null });
    }

    if (action === 'exchangeCodeForSession') {
      const result = await localExchangeResetCode(String(body.code ?? ''));
      const res = NextResponse.json({ data: result, error: null });
      if (result.session) {
        applySessionCookie(res, result.session.access_token, { url: request.url, proto });
      }
      return res;
    }

    if (action === 'setSession') {
      const token = String(body.access_token ?? '');
      const claims = await verifySessionToken(token);
      if (!claims) {
        return NextResponse.json(
          { data: {}, error: { message: 'Invalid session token' } },
          { status: 401 }
        );
      }
      const { user } = await localGetUserByToken(token);
      if (!user) {
        return NextResponse.json(
          { data: {}, error: { message: 'User not found' } },
          { status: 401 }
        );
      }
      const res = NextResponse.json({
        data: { session: { access_token: token, token_type: 'bearer', user } },
        error: null,
      });
      applySessionCookie(res, token, { url: request.url, proto });
      return res;
    }

    return NextResponse.json(
      { data: {}, error: { message: `Unsupported auth action: ${action}` } },
      { status: 400 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        data: {},
        error: { message: err instanceof Error ? err.message : 'Authentication error' },
      },
      { status: 400 }
    );
  }
}
