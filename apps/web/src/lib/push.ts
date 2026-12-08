import { createAdminClient } from './supabase/server';

export async function dispatchPushNotification(params: {
  recipientUserId: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}): Promise<void> {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY.includes('your-supabase')) {
      return;
    }

    const admin = createAdminClient();
    const { data: tokens } = await admin
      .from('user_push_tokens')
      .select('expo_push_token')
      .eq('user_id', params.recipientUserId)
      .eq('is_active', true);

    if (!tokens || tokens.length === 0) return;

    const messages = tokens.map((t) => ({
      to: t.expo_push_token,
      sound: 'default',
      title: params.title,
      body: params.body,
      data: params.data ?? {},
    }));

    // Free-tier Expo Push API
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
  } catch {
    // Push delivery should never fail the primary database action
  }
}
