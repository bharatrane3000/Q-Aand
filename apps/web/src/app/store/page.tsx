import React from 'react';
import type {
  CoinTransaction,
  Profile,
  StoreItem,
  StoreRedemption,
  UserInventoryItem,
} from '@globalqa/shared';
import {
  createServerSupabaseClient,
  getServerUserContext,
  isServerSupabaseConfigured,
} from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';
import { StoreClient } from './StoreClient';

export const dynamic = 'force-dynamic';

export default async function RewardStorePage() {
  let items: StoreItem[] = [];
  let profile: Profile | null = null;
  let inventory: UserInventoryItem[] = [];
  let redemptions: StoreRedemption[] = [];
  let coinTransactions: CoinTransaction[] = [];

  if (isServerSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const { user } = await getServerUserContext();

      const { data: itemsData } = await supabase
        .from('store_items')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      items = (itemsData ?? []) as StoreItem[];

      if (user) {
        const [{ data: p }, { data: inv }, { data: red }, { data: txs }] = await Promise.all([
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
        profile = (p as Profile | null) ?? null;
        inventory = (inv ?? []) as UserInventoryItem[];
        redemptions = (red ?? []) as StoreRedemption[];
        coinTransactions = (txs ?? []) as CoinTransaction[];
      }
    } catch {
      // Fallback empty state
    }
  }

  return (
    <AppShell>
      <StoreClient
        initialItems={items}
        initialProfile={profile}
        initialInventory={inventory}
        initialRedemptions={redemptions}
        initialTransactions={coinTransactions}
      />
    </AppShell>
  );
}
