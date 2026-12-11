'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  Check,
  Coins,
  CreditCard,
  Crown,
  Eye,
  Flame,
  Gem,
  Gift,
  History,
  Lock,
  Printer,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Ticket,
  Zap,
} from 'lucide-react';
import {
  RANK_LEVELS,
  formatRelativeTime,
  getUserIdCardTheme,
  profileToRankCardData,
  type CoinTransaction,
  type Profile,
  type RankLevel,
  type StoreItem,
  type StoreRedemption,
  type UserInventoryItem,
} from '@globalqa/shared';
import { useApp } from '@/components/providers/AppProvider';
import { UserRankIdCard } from '@/components/ui/UserRankIdCard';
import { CertificateModal } from '@/components/ui/CertificateModal';

type StoreTab = 'all' | 'skins' | 'cosmetics' | 'rewards' | 'inventory' | 'ledger';

const RANK_INDEX: Record<RankLevel, number> = {
  'Bronze Helper': 1,
  'Silver Helper': 2,
  'Gold Helper': 3,
  'Diamond Helper': 4,
  'Legend Helper': 5,
};

function CategoryIcon({ icon, className }: { icon: string; className?: string }) {
  switch (icon) {
    case 'Crown':
      return <Crown className={className} />;
    case 'Gem':
      return <Gem className={className} />;
    case 'Award':
      return <Award className={className} />;
    case 'Ticket':
      return <Ticket className={className} />;
    case 'Gift':
      return <Gift className={className} />;
    case 'CreditCard':
      return <CreditCard className={className} />;
    case 'Flame':
      return <Flame className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    case 'ShieldCheck':
      return <ShieldCheck className={className} />;
    case 'Shield':
      return <Shield className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export function StoreClient({
  initialItems,
  initialProfile,
  initialInventory,
  initialRedemptions,
  initialTransactions,
}: {
  initialItems: StoreItem[];
  initialProfile: Profile | null;
  initialInventory: UserInventoryItem[];
  initialRedemptions: StoreRedemption[];
  initialTransactions: CoinTransaction[];
}) {
  const { refreshUser } = useApp();

  const [items, setItems] = useState<StoreItem[]>(initialItems);
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [inventory, setInventory] = useState<UserInventoryItem[]>(initialInventory);
  const [redemptions, setRedemptions] = useState<StoreRedemption[]>(initialRedemptions);
  const [transactions, setTransactions] = useState<CoinTransaction[]>(initialTransactions);

  const [tab, setTab] = useState<StoreTab>('all');
  const [previewSkinSlug, setPreviewSkinSlug] = useState<string | null>(
    initialProfile?.equipped_card_skin ?? null
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [redeemTarget, setRedeemTarget] = useState<StoreItem | null>(null);
  const [deliveryEmail, setDeliveryEmail] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [certificateModal, setCertificateModal] = useState<StoreRedemption | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const ownedItemIds = useMemo(
    () => new Set(inventory.map((inv) => inv.item_id)),
    [inventory]
  );

  const reloadStore = async () => {
    const res = await fetch('/api/store', { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as {
      items?: StoreItem[];
      profile?: Profile | null;
      inventory?: UserInventoryItem[];
      redemptions?: StoreRedemption[];
      coinTransactions?: CoinTransaction[];
    };
    if (data.items) setItems(data.items);
    if (data.profile !== undefined) setProfile(data.profile ?? null);
    if (data.inventory) setInventory(data.inventory);
    if (data.redemptions) setRedemptions(data.redemptions);
    if (data.coinTransactions) setTransactions(data.coinTransactions);
    await refreshUser();
  };

  const handlePurchase = async (
    item: StoreItem,
    details: { contact_email?: string; note?: string } = {}
  ) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusyId(item.id);
    try {
      const res = await fetch('/api/store', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'purchase',
          item_id: item.id,
          delivery_details: details,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        result?: { reward_code?: string | null };
      };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Could not complete purchase');
        return;
      }

      if (item.category === 'card_skin') {
        setPreviewSkinSlug(item.slug);
      }
      setRedeemTarget(null);
      setDeliveryEmail('');
      setDeliveryNote('');
      setStatusMsg(
        data.result?.reward_code
          ? `Unlocked ${item.name}! Serial: ${data.result.reward_code}`
          : item.requires_approval
          ? `Redemption submitted for "${item.name}". Pending admin review.`
          : `Unlocked & equipped "${item.name}"!`
      );
      await reloadStore();
    } finally {
      setBusyId(null);
    }
  };

  const handleEquip = async (
    category: 'card_skin' | 'profile_title' | 'banner_theme',
    slug: string | null
  ) => {
    setErrorMsg('');
    setStatusMsg('');
    setBusyId(slug ?? `reset-${category}`);
    try {
      const res = await fetch('/api/store', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'equip',
          category,
          item_slug: slug,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Failed to update equipped perk');
        return;
      }
      if (category === 'card_skin') setPreviewSkinSlug(slug);
      setStatusMsg(slug ? 'Cosmetic equipped on your profile!' : 'Reverted to default style.');
      await reloadStore();
    } finally {
      setBusyId(null);
    }
  };

  const filteredItems = items.filter((item) => {
    if (tab === 'skins') return item.category === 'card_skin';
    if (tab === 'cosmetics')
      return item.category === 'profile_title' || item.category === 'banner_theme';
    if (tab === 'rewards')
      return (
        item.category === 'certificate' ||
        item.category === 'coupon' ||
        item.category === 'merch' ||
        item.category === 'voucher'
      );
    return true;
  });

  const coinBalance = profile?.coin_balance ?? 0;
  const userRankOrder = profile ? RANK_INDEX[profile.rank_level] ?? 1 : 0;

  const previewCard = useMemo(() => {
    if (!profile) return null;
    const base = profileToRankCardData(profile);
    return {
      ...base,
      rankLevel: base.unlocked ? base.rankLevel : ('Silver Helper' as RankLevel),
      unlocked: true,
      equippedCardSkin: previewSkinSlug,
    };
  }, [profile, previewSkinSlug]);

  return (
    <div className="space-y-6">
      {/* Dual Wallet Hero */}
      <div className="card-surface p-6 bg-gradient-to-br from-[#12162b] via-[#0f1628] to-[#0a0f1d] border-amber-500/30 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.18em] text-amber-300">
              <ShoppingBag className="w-4 h-4" />
              <span>GlobalQA Dual-Wallet Reward Store</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              Spend Helper Coins Without Losing Your Rank
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Every helpful answer (+2), upvote (+10), best answer (+50), helpful comment (+3), and
              verified bonus (+15) earns both <strong>Lifetime Reputation</strong> (for your Rank
              &amp; Shield ID Card) and <strong>Helper Coins</strong> (1:1) to spend here or attach
              as Question Bounties.
            </p>
          </div>

          {profile ? (
            <div className="grid grid-cols-2 gap-3 shrink-0">
              <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 px-4 py-3.5 min-w-[155px]">
                <div className="text-[11px] font-semibold text-amber-200 flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  <span>Spendable Balance</span>
                </div>
                <div className="text-2xl font-black text-amber-300 mt-1">
                  {coinBalance.toLocaleString()}
                </div>
                <div className="text-[10px] text-amber-200/80">Helper Coins</div>
              </div>

              <div className="rounded-2xl border border-indigo-400/35 bg-indigo-500/10 px-4 py-3.5 min-w-[155px]">
                <div className="text-[11px] font-semibold text-indigo-200">
                  Lifetime Rank (Safe)
                </div>
                <div className="text-2xl font-black text-white mt-1">
                  {profile.reputation_points.toLocaleString()}
                </div>
                <div className="text-[10px] text-indigo-300">{profile.rank_level}</div>
              </div>
            </div>
          ) : (
            <Link
              href="/login?next=/store"
              className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-bold transition whitespace-nowrap"
            >
              Sign In to Earn &amp; Redeem
            </Link>
          )}
        </div>

        {/* Equipped Loadout Strip */}
        {profile && (
          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-white/10 text-xs">
            <span className="text-[var(--text-muted)] font-semibold">Active Loadout:</span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white font-semibold">
              Card Skin:{' '}
              <span className="text-cyan-300">
                {profile.equipped_card_skin
                  ? items.find((i) => i.slug === profile.equipped_card_skin)?.name ??
                    profile.equipped_card_skin
                  : 'Default Rank Metal'}
              </span>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white font-semibold">
              Title:{' '}
              <span className="text-amber-300">{profile.equipped_title || 'None'}</span>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-white font-semibold">
              Banner:{' '}
              <span className="text-indigo-300">{profile.profile_banner_theme ?? 'default'}</span>
            </span>
            {profile.equipped_card_skin && (
              <button
                type="button"
                onClick={() => void handleEquip('card_skin', null)}
                className="text-[11px] text-rose-300 hover:underline"
              >
                Reset Skin
              </button>
            )}
            {profile.equipped_title && (
              <button
                type="button"
                onClick={() => void handleEquip('profile_title', null)}
                className="text-[11px] text-rose-300 hover:underline"
              >
                Clear Title
              </button>
            )}
          </div>
        )}
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-sm font-medium">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'all', label: `All Rewards (${items.length})` },
          { key: 'skins', label: 'ID Card Skins' },
          { key: 'cosmetics', label: 'Titles & Themes' },
          { key: 'rewards', label: 'Certificates, Coupons & Vouchers' },
          ...(profile
            ? [
                { key: 'inventory', label: `My Rewards (${inventory.length + redemptions.length})` },
                { key: 'ledger', label: `Coin Ledger (${transactions.length})` },
              ]
            : []),
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as StoreTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
              tab === item.key
                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-indigo-500/35'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Live Skin Preview Banner */}
      {(tab === 'all' || tab === 'skins') && previewCard && (
        <div className="card-surface p-5 bg-[#080d1a] border-cyan-500/25 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 items-center">
          <div className="flex justify-center">
            <UserRankIdCard card={previewCard} variant="showcase" />
          </div>
          <div className="space-y-2 text-center md:text-left">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-cyan-300">
              Live Shield ID Card Studio
            </div>
            <h2 className="text-lg font-bold text-white">
              Previewing:{' '}
              {previewSkinSlug
                ? items.find((i) => i.slug === previewSkinSlug)?.name ?? previewSkinSlug
                : `${profile?.rank_level} Default Frame`}
            </h2>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-xl">
              Click <strong>Preview Skin</strong> on any Shield ID Card Skin card below to inspect
              how it transforms your collectible Shield ID Card before unlocking.
              {profile?.rank_level === 'Bronze Helper' &&
                ' Note: Shield ID Cards unlock at Silver Helper (500+ reputation points).'}
            </p>
          </div>
        </div>
      )}

      {/* Catalog Grid */}
      {(tab === 'all' || tab === 'skins' || tab === 'cosmetics' || tab === 'rewards') && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const owned = ownedItemIds.has(item.id);
            const meetsRank = !profile || userRankOrder >= (RANK_INDEX[item.min_rank] ?? 1);
            const canAfford = coinBalance >= item.price_coins;
            const outOfStock = item.stock_remaining !== null && item.stock_remaining <= 0;
            const isEquippedSkin =
              item.category === 'card_skin' && profile?.equipped_card_skin === item.slug;
            const isEquippedTitle =
              item.category === 'profile_title' &&
              profile?.equipped_title ===
                String((item.metadata as { title?: string }).title ?? item.name);
            const isEquippedBanner =
              item.category === 'banner_theme' &&
              profile?.profile_banner_theme ===
                String((item.metadata as { theme?: string }).theme ?? item.slug);
            const isEquipped = isEquippedSkin || isEquippedTitle || isEquippedBanner;
            const skinMeta =
              item.category === 'card_skin'
                ? getUserIdCardTheme('Silver Helper', item.slug)
                : null;

            return (
              <div
                key={item.id}
                className="card-surface p-5 flex flex-col justify-between gap-4 hover:border-amber-400/35 transition"
                style={
                  skinMeta
                    ? {
                        borderColor: `${skinMeta.framePrimary}55`,
                        background: `linear-gradient(145deg, ${skinMeta.surfaceTop}, #0b1120)`,
                      }
                    : undefined
                }
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                        <CategoryIcon icon={item.icon} className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-white">{item.name}</h3>
                        <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider">
                          {item.category.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-extrabold whitespace-nowrap inline-flex items-center gap-1">
                      <Coins className="w-3.5 h-3.5" />
                      <span>{item.price_coins.toLocaleString()}</span>
                    </div>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {item.description}
                  </p>

                  <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                    <span
                      className={`px-2 py-0.5 rounded-full border ${
                        meetsRank
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                          : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
                      }`}
                    >
                      {meetsRank ? '✓ ' : '🔒 '}Min Rank: {item.min_rank}
                    </span>
                    {item.requires_approval && (
                      <span className="px-2 py-0.5 rounded-full border border-indigo-400/35 bg-indigo-500/10 text-indigo-300">
                        Admin Verified
                      </span>
                    )}
                    {item.stock_remaining !== null && (
                      <span className="px-2 py-0.5 rounded-full border border-white/10 bg-white/5 text-[var(--text-muted)]">
                        {item.stock_remaining} left
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                  {item.category === 'card_skin' && profile && (
                    <button
                      type="button"
                      onClick={() => setPreviewSkinSlug(item.slug)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 text-cyan-200 text-xs font-semibold hover:bg-cyan-500/20"
                    >
                      <Eye className="w-3.5 h-3.5" /> Preview
                    </button>
                  )}

                  {!profile ? (
                    <Link
                      href="/login?next=/store"
                      className="flex-1 text-center px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                    >
                      Sign In to Unlock
                    </Link>
                  ) : isEquipped ? (
                    <span className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                      <Check className="w-3.5 h-3.5" /> Equipped
                    </span>
                  ) : owned &&
                    (item.category === 'card_skin' ||
                      item.category === 'profile_title' ||
                      item.category === 'banner_theme') ? (
                    <button
                      type="button"
                      disabled={busyId === item.slug}
                      onClick={() =>
                        void handleEquip(
                          item.category as 'card_skin' | 'profile_title' | 'banner_theme',
                          item.slug
                        )
                      }
                      className="flex-1 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold"
                    >
                      Equip Now
                    </button>
                  ) : owned && item.category === 'certificate' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const cert = redemptions.find((r) => r.item_id === item.id);
                        if (cert) setCertificateModal(cert);
                        else setTab('inventory');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/45 text-amber-200 text-xs font-bold"
                    >
                      <Printer className="w-3.5 h-3.5" /> View Certificate
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!meetsRank || !canAfford || outOfStock || busyId === item.id}
                      onClick={() => {
                        if (item.requires_approval) {
                          setRedeemTarget(item);
                        } else {
                          void handlePurchase(item);
                        }
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 disabled:text-slate-400 text-slate-950 text-xs font-extrabold transition"
                    >
                      {!meetsRank || !canAfford || outOfStock ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Coins className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {busyId === item.id
                          ? 'Processing...'
                          : outOfStock
                          ? 'Out of Stock'
                          : !meetsRank
                          ? `Need ${item.min_rank}`
                          : !canAfford
                          ? `Need ${(item.price_coins - coinBalance).toLocaleString()} Coins`
                          : item.requires_approval
                          ? `Redeem (${item.price_coins})`
                          : `Unlock (${item.price_coins})`}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inventory & Redemptions Tab */}
      {tab === 'inventory' && profile && (
        <div className="space-y-6">
          <div className="card-surface p-5 space-y-4">
            <h2 className="font-bold text-base">Owned Perks &amp; Cosmetics ({inventory.length})</h2>
            {inventory.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                You haven&apos;t unlocked any skins, titles, or certificates yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {inventory.map((inv) => {
                  const item = inv.item;
                  if (!item) return null;
                  const canEquip =
                    item.category === 'card_skin' ||
                    item.category === 'profile_title' ||
                    item.category === 'banner_theme';
                  return (
                    <div
                      key={inv.id}
                      className="elevated-surface p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-sm">{item.name}</div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Unlocked {formatRelativeTime(inv.purchased_at)} • {inv.purchased_coins}{' '}
                          Coins
                        </div>
                      </div>
                      {canEquip && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleEquip(
                              item.category as 'card_skin' | 'profile_title' | 'banner_theme',
                              item.slug
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
                        >
                          Equip
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="card-surface p-5 space-y-4">
            <h2 className="font-bold text-base">
              Certificates, Coupons &amp; Voucher Redemptions ({redemptions.length})
            </h2>
            {redemptions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No redemptions submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {redemptions.map((red) => (
                  <div
                    key={red.id}
                    className="elevated-surface p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="font-bold text-sm">
                        {red.item?.name ?? 'Reward Redemption'}
                      </div>
                      <div className="text-[var(--text-muted)]">
                        Spent {red.coins_spent} Coins • {formatRelativeTime(red.created_at)}
                      </div>
                      {red.reward_code && (
                        <div className="font-mono font-bold text-emerald-300">
                          Reward / Serial Code: {red.reward_code}
                        </div>
                      )}
                      {red.reviewer_notes && (
                        <div className="text-[var(--text-secondary)]">
                          Note: {red.reviewer_notes}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold uppercase text-[10px] ${
                          red.status === 'fulfilled'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : red.status === 'rejected'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {red.status}
                      </span>
                      {red.item?.category === 'certificate' && (
                        <button
                          type="button"
                          onClick={() => setCertificateModal(red)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold"
                        >
                          <Printer className="w-3.5 h-3.5" /> Print Certificate
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Coin Ledger Tab */}
      {tab === 'ledger' && profile && (
        <div className="card-surface divide-y divide-[var(--border-subtle)]">
          <div className="p-4 flex items-center gap-2 font-bold text-sm">
            <History className="w-4 h-4 text-amber-400" />
            <span>Helper Coins Audit Ledger</span>
          </div>
          {transactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">
              Earn reputation through helpful answers &amp; upvotes to see coin transactions here.
            </div>
          ) : (
            transactions.map((tx) => (
              <div key={tx.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">
                    {tx.reason || tx.tx_type.replace(/_/g, ' ')}
                  </div>
                  <div className="text-[var(--text-muted)]">
                    {formatRelativeTime(tx.created_at)} • Balance after:{' '}
                    {tx.balance_after.toLocaleString()} Coins
                  </div>
                </div>
                <span
                  className={`font-extrabold text-sm ${
                    tx.coins_delta >= 0 ? 'text-amber-300' : 'text-rose-400'
                  }`}
                >
                  {tx.coins_delta >= 0 ? `+${tx.coins_delta}` : tx.coins_delta} Coins
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Redemption Delivery Modal for Coupons / Merch / Vouchers */}
      {redeemTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md card-surface p-6 space-y-4">
            <div className="space-y-1">
              <h3 className="text-lg font-bold">Redeem {redeemTarget.name}</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Costs <strong>{redeemTarget.price_coins.toLocaleString()} Helper Coins</strong>. Our
                admin team will review your account history and deliver your voucher/merch reward.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Delivery Email (optional)
                </label>
                <input
                  type="email"
                  value={deliveryEmail}
                  onChange={(e) => setDeliveryEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="input-surface w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Delivery Note / Size / Preference (optional)
                </label>
                <textarea
                  rows={3}
                  value={deliveryNote}
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  placeholder="Preferred voucher region, T-shirt size, or shipping details..."
                  className="input-surface w-full px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRedeemTarget(null)}
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === redeemTarget.id}
                onClick={() =>
                  void handlePurchase(redeemTarget, {
                    contact_email: deliveryEmail.trim(),
                    note: deliveryNote.trim(),
                  })
                }
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
              >
                {busyId === redeemTarget.id
                  ? 'Submitting...'
                  : `Confirm (${redeemTarget.price_coins} Coins)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Certificate Modal */}
      {certificateModal && profile && (
        <CertificateModal
          redemption={certificateModal}
          profile={profile}
          onClose={() => setCertificateModal(null)}
        />
      )}

      {/* Rank Tier Reference Footer */}
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span>Anti-abuse protected: vouchers &amp; merch require clean moderation history.</span>
        <div className="flex flex-wrap gap-2">
          {RANK_LEVELS.map((r) => (
            <span key={r.level} className="px-2 py-0.5 rounded bg-white/5 text-[11px]">
              {r.level}: {r.minPoints.toLocaleString()}+ Rep
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
