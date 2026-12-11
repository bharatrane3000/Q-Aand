import { NextRequest, NextResponse } from 'next/server';
import {
  adminCoinGrantSchema,
  adminRedemptionReviewSchema,
  adminStoreItemSchema,
} from '@globalqa/shared';
import { requireStaff } from '@/lib/admin-auth';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;

    const [{ data: items, error: iErr }, { data: redemptions, error: rErr }] = await Promise.all([
      guard.adminClient
        .from('store_items')
        .select('*')
        .order('sort_order', { ascending: true }),
      guard.adminClient
        .from('store_redemptions')
        .select('*, item:store_items(*), user:profiles!store_redemptions_user_id_fkey(id,username,display_name,rank_level,reputation_points,coin_balance)')
        .order('created_at', { ascending: false })
        .limit(80),
    ]);

    if (iErr || rErr) {
      return NextResponse.json(
        { error: iErr?.message ?? rErr?.message ?? 'Failed to fetch admin store data' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      items: items ?? [],
      redemptions: redemptions ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load store admin' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'create_item');

    const guard = await requireStaff(true);
    if (!guard.ok) return guard.response;
    const { adminClient, actorId } = guard;

    if (action === 'grant_coins') {
      const parsed = adminCoinGrantSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid coin grant payload' },
          { status: 400 }
        );
      }

      let coinBalance: unknown = null;

      if (guard.hasServiceRole) {
        const { data: newBal, error } = await adminClient.rpc('apply_coin_event', {
          p_user_id: parsed.data.user_id,
          p_actor_id: actorId,
          p_tx_type: parsed.data.coins_delta > 0 ? 'admin_grant' : 'penalty_deduction',
          p_coins_delta: parsed.data.coins_delta,
          p_source_type: 'admin_moderation',
          p_source_id: actorId,
          p_reason: parsed.data.reason,
        });

        if (error) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        coinBalance = newBal;
      } else {
        const { data: prof, error: profErr } = await adminClient
          .from('profiles')
          .select('coin_balance')
          .eq('id', parsed.data.user_id)
          .maybeSingle();
        if (profErr || !prof) {
          return NextResponse.json({ error: profErr?.message ?? 'Target profile not found' }, { status: 400 });
        }
        const nextBal = Math.max(0, (prof.coin_balance ?? 0) + parsed.data.coins_delta);
        const { error: updErr } = await adminClient
          .from('profiles')
          .update({ coin_balance: nextBal })
          .eq('id', parsed.data.user_id);
        if (updErr) return NextResponse.json({ error: updErr.message }, { status: 400 });
        coinBalance = nextBal;
      }

      await adminClient.from('moderation_logs').insert({
        actor_id: actorId,
        action: `admin_coins_${parsed.data.coins_delta >= 0 ? 'grant' : 'deduct'}`,
        target_type: 'user',
        target_id: parsed.data.user_id,
        reason: `${parsed.data.coins_delta} Coins — ${parsed.data.reason}`,
      });

      return NextResponse.json({ ok: true, coin_balance: coinBalance });
    }

    const parsed = adminStoreItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid store item' },
        { status: 400 }
      );
    }

    const { data: item, error } = await adminClient
      .from('store_items')
      .insert({
        slug: parsed.data.slug,
        name: parsed.data.name,
        description: parsed.data.description,
        category: parsed.data.category,
        price_coins: parsed.data.price_coins,
        min_rank: parsed.data.min_rank,
        requires_approval: parsed.data.requires_approval,
        stock_remaining: parsed.data.stock_remaining,
        is_active: true,
        sort_order: 200,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await adminClient.from('moderation_logs').insert({
      actor_id: actorId,
      action: 'store_item_created',
      target_type: 'store_item',
      target_id: item.id,
      reason: `Added store reward "${parsed.data.name}" (${parsed.data.price_coins} Coins)`,
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Admin store action failed' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'review_redemption');

    if (action === 'toggle_item') {
      const guard = await requireStaff(true);
      if (!guard.ok) return guard.response;
      const itemId = String(body.item_id ?? '');
      const isActive = Boolean(body.is_active);
      const { error } = await guard.adminClient
        .from('store_items')
        .update({ is_active: isActive })
        .eq('id', itemId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;

    const parsed = adminRedemptionReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid redemption review payload' },
        { status: 400 }
      );
    }

    const { data, error } = await guard.adminClient.rpc('review_store_redemption', {
      p_redemption_id: parsed.data.redemption_id,
      p_status: parsed.data.status,
      p_reward_code: parsed.data.reward_code || null,
      p_notes: parsed.data.notes,
      p_reviewer_id: guard.actorId,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await guard.adminClient.from('moderation_logs').insert({
      actor_id: guard.actorId,
      action: `store_redemption_${parsed.data.status}`,
      target_type: 'store_redemption',
      target_id: parsed.data.redemption_id,
      reason: parsed.data.notes || `Marked ${parsed.data.status}`,
    });

    return NextResponse.json({ result: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update store item or redemption' },
      { status: 500 }
    );
  }
}
