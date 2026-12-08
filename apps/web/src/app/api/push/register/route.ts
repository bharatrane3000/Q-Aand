import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const { expoPushToken, platform = 'android', deviceName = '' } = (await request.json()) as {
      expoPushToken?: string;
      platform?: string;
      deviceName?: string;
    };

    if (!expoPushToken || !expoPushToken.startsWith('ExponentPushToken[')) {
      return NextResponse.json({ error: 'Invalid Expo push token format' }, { status: 400 });
    }

    const { error } = await supabase.from('user_push_tokens').upsert(
      {
        user_id: user.id,
        expo_push_token: expoPushToken,
        platform,
        device_name: deviceName,
        is_active: true,
      },
      { onConflict: 'expo_push_token' }
    );

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to register push token' },
      { status: 500 }
    );
  }
}
