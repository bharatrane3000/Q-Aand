import { NextRequest, NextResponse } from 'next/server';
import { storeEquipSchema, storePurchaseSchema } from '@globalqa/shared';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data: items, error: itemsErr } = await supabase
      .from('store_items')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (itemsErr) {
      return NextResponse.json({ error: itemsErr.message }, { status: 500 });
    }

    if (!user) {
      return NextResponse.json({
        items: items ?? [],
        profile: null,
        inventory: [],
        redemptions: [],
        coinTransactions: [],
      });
    }

    const [{ data: profile }, { data: inventory }, { data: redemptions }, { data: coinTransactions }] =
      await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        supabase
          .from('user_inventory')
          .select('*, item:store_items(*)')
          .eq('user_id', user.id)
          .order('purchased_at', { ascending: false }),
        supabase
          .from('store_redemptions')
          .select('*, item:store_items(*)')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(30),
        supabase
          .from('coin_transactions')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(30),
      ]);

    return NextResponse.json({
      items: items ?? [],
      profile: profile ?? null,
      inventory: inventory ?? [],
      redemptions: redemptions ?? [],
      coinTransactions: coinTransactions ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load store data' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action ?? 'purchase');

    if (action === 'equip') {
      const parsed = storeEquipSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? 'Invalid equip payload' },
          { status: 400 }
        );
      }

      const { data, error } = await supabase.rpc('equip_store_item', {
        p_category: parsed.data.category,
        p_item_slug: parsed.data.item_slug,
        p_actor_id: user.id,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ result: data });
    }

    const parsed = storePurchaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid purchase payload' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc('purchase_store_item', {
      p_item_id: parsed.data.item_id,
      p_delivery_details: parsed.data.delivery_details,
      p_actor_id: user.id,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ result: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Store transaction failed' },
      { status: 500 }
    );
  }
}
