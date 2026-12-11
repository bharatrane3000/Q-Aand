import { NextRequest, NextResponse } from 'next/server';
import { requireStaff } from '@/lib/admin-auth';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;

    const { data, error } = await guard.adminClient
      .from('badges')
      .select('*')
      .order('created_at', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ badges: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to list badges' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const guard = await requireStaff(true);
    if (!guard.ok) return guard.response;

    const body = await request.json();
    if (body.action === 'award_badge') {
      const { userId, badgeSlug, reason = 'Awarded by administrator' } = body as {
        userId: string;
        badgeSlug: string;
        reason?: string;
      };
      const { data, error } = await guard.adminClient.rpc('award_badge_if_missing', {
        p_user_id: userId,
        p_badge_slug: badgeSlug,
        p_awarded_by: guard.actorId,
        p_reason: reason,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ awarded: Boolean(data) });
    }

    const { slug, name, description, tier = 'special', color = '#f59e0b', icon = 'Award' } = body as {
      slug: string;
      name: string;
      description: string;
      tier?: string;
      color?: string;
      icon?: string;
    };
    const { data, error } = await guard.adminClient
      .from('badges')
      .insert({ slug, name, description, tier, color, icon })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ badge: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Badge action failed' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const guard = await requireStaff(true);
    if (!guard.ok) return guard.response;

    const { id, is_active, name, description, color, tier } = (await request.json()) as {
      id: string;
      is_active?: boolean;
      name?: string;
      description?: string;
      color?: string;
      tier?: string;
    };

    const patch: Record<string, unknown> = {};
    if (typeof is_active === 'boolean') patch.is_active = is_active;
    if (typeof name === 'string' && name.trim()) patch.name = name.trim();
    if (typeof description === 'string' && description.trim()) patch.description = description.trim();
    if (typeof color === 'string' && color.trim()) patch.color = color.trim();
    if (typeof tier === 'string' && tier.trim()) patch.tier = tier.trim();

    const { data, error } = await guard.adminClient
      .from('badges')
      .update(patch)
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ badge: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update badge' },
      { status: 500 }
    );
  }
}
