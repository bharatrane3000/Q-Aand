import { cookies, headers } from 'next/headers';
import type { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from './token';

export async function extractTokenFromRequest(request?: NextRequest | Request): Promise<string | null> {
  if (request) {
    const authHeader = request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    if ('cookies' in request && typeof request.cookies?.get === 'function') {
      return request.cookies.get(SESSION_COOKIE_NAME)?.value ?? null;
    }
  }

  try {
    const hdrs = await headers();
    const authHeader = hdrs.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
  } catch {
    // Outside request headers scope
  }

  try {
    const cookieStore = await cookies();
    return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  } catch {
    return null;
  }
}

export async function resolveHttpActor(request?: NextRequest | Request): Promise<{
  userId: string | null;
  token: string | null;
}> {
  const token = await extractTokenFromRequest(request);
  const claims = await verifySessionToken(token);
  return { userId: claims?.sub ?? null, token: claims ? token : null };
}

export function applySessionCookie(
  response: NextResponse,
  token: string,
  requestUrlOrProto?: { url?: string; proto?: string | null }
): void {
  const isHttps =
    requestUrlOrProto?.proto === 'https' ||
    Boolean(requestUrlOrProto?.url?.startsWith('https://'));

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
