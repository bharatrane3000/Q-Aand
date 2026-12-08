import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/admin-auth';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;

    const { data, error } = await guard.adminClient
      .from('platform_settings')
      .select('*')
      .order('key', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ settings: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load settings' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const guard = await requireStaff(true);
    if (!guard.ok) return guard.response;

    const { key, value } = (await request.json()) as {
      key: string;
      value: Record<string, unknown>;
    };

    const { error } = await guard.adminClient
      .from('platform_settings')
      .update({
        value,
        updated_by: guard.actorId,
        updated_at: new Date().toISOString(),
      })
      .eq('key', key);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await guard.adminClient.from('moderation_logs').insert({
      actor_id: guard.actorId,
      action: 'platform_setting_updated',
      target_type: 'platform_settings',
      reason: `Updated ${key}`,
      metadata: value,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update platform setting' },
      { status: 500 }
    );
  }
}
