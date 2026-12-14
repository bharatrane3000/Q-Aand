import { NextRequest, NextResponse } from 'next/server';
import { registerSchema } from '@globalqa/shared';
import { isLocalBackendMode } from '@globalqa/supabase';
import { checkSlidingWindowRateLimit } from '@/lib/rate-limit';
import { createAdminClient, hasServiceRoleKeyConfigured } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'unknown';

    const rl = checkSlidingWindowRateLimit(`register:${ip}`, 12, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many registration attempts. Please try again in ${rl.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    if (isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE) || !hasServiceRoleKeyConfigured()) {
      return NextResponse.json({ fallbackClientSignup: true });
    }

    const raw = (await request.json()) as Record<string, unknown>;
    const normalized = {
      email: String(raw.email ?? '').trim().toLowerCase(),
      password: String(raw.password ?? ''),
      username: String(raw.username ?? '').trim().toLowerCase(),
      displayName: String(raw.displayName ?? '').trim(),
      country: String(raw.country ?? '').trim(),
      preferredLanguage: String(raw.preferredLanguage ?? 'en').trim() || 'en',
    };

    const parsed = registerSchema.safeParse(normalized);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid registration form' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const cleanUsername = parsed.data.username.toLowerCase();

    const { data: existingUsername } = await admin
      .from('profiles')
      .select('id')
      .eq('username', cleanUsername)
      .maybeSingle();

    if (existingUsername) {
      return NextResponse.json(
        { error: 'That username is already taken. Please choose another.' },
        { status: 409 }
      );
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        username: cleanUsername,
        display_name: parsed.data.displayName,
        country: parsed.data.country,
        preferred_language: parsed.data.preferredLanguage,
      },
    });

    if (createErr || !created.user) {
      const msg = createErr?.message ?? 'Failed to create account';
      const isDuplicateEmail =
        msg.toLowerCase().includes('already') || msg.toLowerCase().includes('registered');
      return NextResponse.json(
        {
          error: isDuplicateEmail
            ? 'An account with this email already exists. Please sign in instead.'
            : msg,
        },
        { status: isDuplicateEmail ? 409 : 400 }
      );
    }

    return NextResponse.json({ ok: true, userId: created.user.id }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected registration error' },
      { status: 500 }
    );
  }
}
