import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  formatRelativeTime,
  type CoinTransaction,
  type RankLevel,
  type StoreItem,
  type StoreRedemption,
  type UserInventoryItem,
} from '@globalqa/shared';
import { isMobileSupabaseConfigured, supabase } from '../src/lib/supabase';
import { useMobileAuth } from '../src/context/MobileAuthContext';

const RANK_INDEX: Record<RankLevel, number> = {
  'Bronze Helper': 1,
  'Silver Helper': 2,
  'Gold Helper': 3,
  'Diamond Helper': 4,
  'Legend Helper': 5,
};

export default function MobileStoreScreen() {
  const router = useRouter();
  const { userId, profile, theme, refreshProfile } = useMobileAuth();
  const [items, setItems] = useState<StoreItem[]>([]);
  const [inventory, setInventory] = useState<UserInventoryItem[]>([]);
  const [redemptions, setRedemptions] = useState<StoreRedemption[]>([]);
  const [transactions, setTransactions] = useState<CoinTransaction[]>([]);
  const [tab, setTab] = useState<'shop' | 'rewards' | 'ledger'>('shop');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isMobileSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const { data: catalog } = await supabase
      .from('store_items')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    setItems((catalog ?? []) as StoreItem[]);

    if (userId) {
      const [{ data: inv }, { data: red }, { data: txs }] = await Promise.all([
        supabase
          .from('user_inventory')
          .select('*, item:store_items(*)')
          .eq('user_id', userId)
          .order('purchased_at', { ascending: false }),
        supabase
          .from('store_redemptions')
          .select('*, item:store_items(*)')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),
        supabase
          .from('coin_transactions')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(25),
      ]);
      setInventory((inv ?? []) as UserInventoryItem[]);
      setRedemptions((red ?? []) as StoreRedemption[]);
      setTransactions((txs ?? []) as CoinTransaction[]);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePurchase = async (item: StoreItem) => {
    if (!userId) {
      router.push('/login');
      return;
    }
    setBusyId(item.id);
    try {
      const { data, error } = await supabase.rpc('purchase_store_item', {
        p_item_id: item.id,
        p_delivery_details: {},
        p_actor_id: userId,
      });
      if (error) {
        Alert.alert('Store Notice', error.message);
        return;
      }
      const resObj = (data ?? {}) as { reward_code?: string | null };
      Alert.alert(
        'Reward Unlocked!',
        resObj.reward_code
          ? `${item.name} unlocked!\nCode: ${resObj.reward_code}`
          : item.requires_approval
          ? `Redemption submitted for ${item.name}. Staff review pending.`
          : `${item.name} unlocked and equipped on your profile!`
      );
      await Promise.all([refreshProfile(), load()]);
    } finally {
      setBusyId(null);
    }
  };

  const handleEquip = async (
    category: 'card_skin' | 'profile_title' | 'banner_theme',
    slug: string | null
  ) => {
    if (!userId) return;
    setBusyId(slug ?? category);
    try {
      const { error } = await supabase.rpc('equip_store_item', {
        p_category: category,
        p_item_slug: slug,
        p_actor_id: userId,
      });
      if (error) {
        Alert.alert('Equip Failed', error.message);
        return;
      }
      await refreshProfile();
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  const ownedIds = new Set(inventory.map((i) => i.item_id));
  const coinBalance = profile?.coin_balance ?? 0;
  const userRankIdx = profile ? RANK_INDEX[profile.rank_level] ?? 1 : 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bgPrimary }}
      contentContainerStyle={{ padding: 16, gap: 14 }}
    >
      {/* Dual Wallet Card */}
      <View
        style={{
          backgroundColor: theme.bgSecondary,
          borderColor: 'rgba(251,191,36,0.4)',
          borderWidth: 1,
          borderRadius: 16,
          padding: 16,
          gap: 6,
        }}
      >
        <Text style={{ color: theme.amber, fontSize: 12, fontWeight: '800' }}>
          SPENDABLE HELPER COINS (RANK SAFE)
        </Text>
        <Text style={{ color: theme.textPrimary, fontSize: 28, fontWeight: '900' }}>
          {coinBalance.toLocaleString()} Coins
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>
          Lifetime Rank: {profile?.rank_level ?? 'Guest'} (
          {(profile?.reputation_points ?? 0).toLocaleString()} pts — never decreases when spending
          coins)
        </Text>
      </View>

      {/* Tabs */}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[
          { key: 'shop', label: `Catalog (${items.length})` },
          { key: 'rewards', label: `My Rewards (${inventory.length + redemptions.length})` },
          { key: 'ledger', label: `Ledger (${transactions.length})` },
        ].map((item) => (
          <Pressable
            key={item.key}
            onPress={() => setTab(item.key as 'shop' | 'rewards' | 'ledger')}
            style={{
              flex: 1,
              backgroundColor: tab === item.key ? theme.accent : theme.bgSecondary,
              borderColor: theme.border,
              borderWidth: 1,
              borderRadius: 10,
              paddingVertical: 9,
              alignItems: 'center',
            }}
          >
            <Text
              style={{
                color: tab === item.key ? '#fff' : theme.textSecondary,
                fontSize: 12,
                fontWeight: '700',
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'shop' &&
        items.map((item) => {
          const owned = ownedIds.has(item.id);
          const meetsRank = !profile || userRankIdx >= (RANK_INDEX[item.min_rank] ?? 1);
          const canAfford = coinBalance >= item.price_coins;
          const isEquipped =
            (item.category === 'card_skin' && profile?.equipped_card_skin === item.slug) ||
            (item.category === 'profile_title' &&
              profile?.equipped_title ===
                String((item.metadata as { title?: string }).title ?? item.name));

          const equippable =
            item.category === 'card_skin' ||
            item.category === 'profile_title' ||
            item.category === 'banner_theme';

          return (
            <View
              key={item.id}
              style={{
                backgroundColor: theme.bgSecondary,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 14,
                padding: 14,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ color: theme.textPrimary, fontWeight: '800', fontSize: 15, flex: 1 }}>
                  {item.name}
                </Text>
                <Text style={{ color: theme.amber, fontWeight: '900', fontSize: 14 }}>
                  {item.price_coins} Coins
                </Text>
              </View>
              <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{item.description}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                Min Rank: {item.min_rank}
                {item.requires_approval ? ' • Admin Verified' : ''}
              </Text>

              {isEquipped ? (
                <View
                  style={{
                    backgroundColor: 'rgba(16,185,129,0.18)',
                    borderRadius: 10,
                    paddingVertical: 10,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: theme.emerald, fontWeight: '800', fontSize: 12 }}>
                    ✓ Equipped
                  </Text>
                </View>
              ) : owned && equippable ? (
                <Pressable
                  disabled={busyId === item.slug}
                  onPress={() =>
                    void handleEquip(
                      item.category as 'card_skin' | 'profile_title' | 'banner_theme',
                      item.slug
                    )
                  }
                  style={{
                    backgroundColor: theme.accent,
                    borderRadius: 10,
                    paddingVertical: 10,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Equip Now</Text>
                </Pressable>
              ) : (
                <Pressable
                  disabled={!meetsRank || !canAfford || busyId === item.id}
                  onPress={() => void handlePurchase(item)}
                  style={{
                    backgroundColor:
                      meetsRank && canAfford ? theme.amber : 'rgba(148,163,184,0.15)',
                    borderRadius: 10,
                    paddingVertical: 10,
                    alignItems: 'center',
                  }}
                >
                  <Text
                    style={{
                      color: meetsRank && canAfford ? '#090d16' : theme.textMuted,
                      fontWeight: '800',
                      fontSize: 12,
                    }}
                  >
                    {busyId === item.id
                      ? 'Processing...'
                      : !meetsRank
                      ? `Need ${item.min_rank}`
                      : !canAfford
                      ? `Need ${item.price_coins - coinBalance} more Coins`
                      : `Unlock for ${item.price_coins} Coins`}
                  </Text>
                </Pressable>
              )}
            </View>
          );
        })}

      {tab === 'rewards' && (
        <View style={{ gap: 10 }}>
          {redemptions.map((red) => (
            <View
              key={red.id}
              style={{
                backgroundColor: theme.bgSecondary,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 12,
                padding: 14,
                gap: 4,
              }}
            >
              <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
                {red.item?.name ?? 'Reward'}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                Status: {red.status.toUpperCase()} • {red.coins_spent} Coins
              </Text>
              {red.reward_code ? (
                <Text style={{ color: theme.emerald, fontWeight: '800', fontSize: 12 }}>
                  Code: {red.reward_code}
                </Text>
              ) : null}
            </View>
          ))}
          {redemptions.length === 0 && inventory.length === 0 && (
            <Text style={{ color: theme.textMuted, textAlign: 'center', padding: 20 }}>
              No store items redeemed yet.
            </Text>
          )}
        </View>
      )}

      {tab === 'ledger' && (
        <View style={{ gap: 8 }}>
          {transactions.map((tx) => (
            <View
              key={tx.id}
              style={{
                backgroundColor: theme.bgSecondary,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 12,
                padding: 12,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '600' }}>
                  {tx.reason || tx.tx_type}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>
                  {formatRelativeTime(tx.created_at)} • Balance: {tx.balance_after}
                </Text>
              </View>
              <Text
                style={{
                  color: tx.coins_delta >= 0 ? theme.amber : theme.rose,
                  fontWeight: '800',
                  fontSize: 13,
                }}
              >
                {tx.coins_delta >= 0 ? `+${tx.coins_delta}` : tx.coins_delta}
              </Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
