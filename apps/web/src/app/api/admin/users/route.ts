import { NextRequest, NextResponse } from 'next/server';
import { adminReputationActionSchema } from '@globalqa/shared';
import { requireStaff } from '@/lib/admin-auth';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;

    const { data, error } = await guard.adminClient
      .from('users')
      .select('*, profile:profiles(*)')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ users: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to fetch users' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body as { action: string };

    // Moderator & role assignments strictly require admin role
    const needsFullAdmin = action === 'set_role' || action === 'adjust_reputation';
    const guard = await requireStaff(needsFullAdmin);
    if (!guard.ok) return guard.response;
    const { adminClient, actorId } = guard;

    if (action === 'set_status') {
      const { userId, status, reason = '', suspendedUntil = null } = body as {
        userId: string;
        status: 'active' | 'suspended' | 'banned';
        reason?: string;
        suspendedUntil?: string | null;
      };
      if (userId === actorId) {
        return NextResponse.json({ error: 'Cannot suspend or ban yourself' }, { status: 400 });
      }
      const { error } = await adminClient
        .from('users')
        .update({
          account_status: status,
          suspension_reason: reason || null,
          suspended_until: suspendedUntil,
        })
        .eq('id', userId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: `user_status_${status}`,
        target_type: 'user',
        target_id: userId,
        reason,
      });

      return NextResponse.json({ ok: true });
    }

    if (action === 'set_role') {
      const { userId, role } = body as { userId: string; role: 'user' | 'moderator' | 'admin' };
      const { error } = await adminClient.from('users').update({ role }).eq('id', userId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: `user_role_${role}`,
        target_type: 'user',
        target_id: userId,
        reason: `Role changed to ${role}`,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === 'adjust_reputation') {
      const parsed = adminReputationActionSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid reputation action' },
          { status: 400 }
        );
      }

      const { user_id, event_type, points_delta, reason } = parsed.data;
      let newPoints: unknown = null;

      if (guard.hasServiceRole) {
        const { data, error } = await adminClient.rpc('apply_reputation_event', {
          p_user_id: user_id,
          p_actor_id: actorId,
          p_event_type: event_type,
          p_points_delta: points_delta,
          p_source_type: 'admin_moderation',
          p_source_id: actorId,
          p_dedupe_key: null,
          p_reason: reason,
        });
        if (error) return NextResponse.json({ error: error.message }, { status: 400 });
        newPoints = data;
      } else {
        const { data: prof, error: profErr } = await adminClient
          .from('profiles')
          .select('reputation_points, coin_balance')
          .eq('id', user_id)
          .maybeSingle();
        if (profErr || !prof) {
          return NextResponse.json({ error: profErr?.message ?? 'Target profile not found' }, { status: 400 });
        }
        const nextRep = Math.max(0, (prof.reputation_points ?? 0) + points_delta);
        const nextCoins = Math.max(0, (prof.coin_balance ?? 0) + points_delta);
        const { error: updErr } = await adminClient
          .from('profiles')
          .update({ reputation_points: nextRep, coin_balance: nextCoins })
          .eq('id', user_id);
        if (updErr) return NextResponse.json({ error: updErr.message }, { status: 400 });
        newPoints = nextRep;
      }

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: `reputation_${event_type}`,
        target_type: 'user',
        target_id: user_id,
        reason,
        metadata: { points_delta },
      });

      return NextResponse.json({ ok: true, newPoints });
    }

    return NextResponse.json({ error: 'Unknown user management action' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Admin user action failed' },
      { status: 500 }
    );
  }
}
