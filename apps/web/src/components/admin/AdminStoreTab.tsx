'use client';

import React, { useState } from 'react';
import { Check, Coins, Gift, Plus, ShieldCheck, ShoppingBag, X } from 'lucide-react';
import type { RankLevel, StoreItem, StoreItemCategory } from '@globalqa/shared';
import type { AdminStoreRedemptionRow, AdminUserRow } from './types';

export function AdminStoreTab({
  items,
  redemptions,
  users,
  canEdit,
  onReviewRedemption,
  onCreateItem,
  onToggleItem,
  onGrantCoins,
}: {
  items: StoreItem[];
  redemptions: AdminStoreRedemptionRow[];
  users: AdminUserRow[];
  canEdit: boolean;
  onReviewRedemption: (params: {
    redemption_id: string;
    status: 'approved' | 'fulfilled' | 'rejected';
    reward_code?: string;
    notes?: string;
  }) => Promise<boolean>;
  onCreateItem: (payload: {
    slug: string;
    name: string;
    description: string;
    category: StoreItemCategory;
    price_coins: number;
    min_rank: RankLevel;
    requires_approval: boolean;
    stock_remaining: number | null;
  }) => Promise<boolean>;
  onToggleItem: (item: StoreItem) => Promise<void>;
  onGrantCoins: (payload: { user_id: string; coins_delta: number; reason: string }) => Promise<boolean>;
}) {
  const [rewardCodes, setRewardCodes] = useState<Record<string, string>>({});
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const [newSlug, setNewSlug] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newCategory, setNewCategory] = useState<StoreItemCategory>('coupon');
  const [newPrice, setNewPrice] = useState('400');
  const [newMinRank, setNewMinRank] = useState<RankLevel>('Silver Helper');
  const [newRequiresApproval, setNewRequiresApproval] = useState(true);
  const [newStock, setNewStock] = useState('50');

  const [grantUserId, setGrantUserId] = useState(users[0]?.id ?? '');
  const [grantDelta, setGrantDelta] = useState('100');
  const [grantReason, setGrantReason] = useState('');

  const handleReview = async (
    redemptionId: string,
    status: 'approved' | 'fulfilled' | 'rejected'
  ) => {
    setBusyId(redemptionId);
    try {
      await onReviewRedemption({
        redemption_id: redemptionId,
        status,
        reward_code: rewardCodes[redemptionId] ?? '',
        notes: notesMap[redemptionId] ?? '',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onCreateItem({
      slug: newSlug.trim(),
      name: newName.trim(),
      description: newDesc.trim(),
      category: newCategory,
      price_coins: Number(newPrice),
      min_rank: newMinRank,
      requires_approval: newRequiresApproval,
      stock_remaining: newStock.trim() ? Number(newStock) : null,
    });
    if (ok) {
      setNewSlug('');
      setNewName('');
      setNewDesc('');
    }
  };

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = grantUserId || users[0]?.id || '';
    if (!uid) return;
    const ok = await onGrantCoins({
      user_id: uid,
      coins_delta: Number(grantDelta),
      reason: grantReason.trim(),
    });
    if (ok) {
      setGrantReason('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Redemption Approval Queue */}
      <div className="card-surface p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Gift className="w-4 h-4 text-amber-400" />
            <span>Reward Store Redemptions &amp; Vouchers ({redemptions.length})</span>
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            Rejecting automatically refunds Helper Coins
          </span>
        </div>

        {redemptions.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No store redemptions recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {redemptions.map((red) => {
              const isFinal = red.status === 'fulfilled' || red.status === 'rejected';
              return (
                <div
                  key={red.id}
                  className="elevated-surface p-4 space-y-3 border border-[var(--border-subtle)]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm">
                        {red.item?.name ?? 'Reward Item'} •{' '}
                        <span className="text-amber-300">{red.coins_spent} Coins</span>
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        User: @{red.user?.username ?? 'member'} ({red.user?.rank_level ?? 'Member'}) •{' '}
                        {new Date(red.created_at).toLocaleString()}
                      </div>
                      {red.delivery_details &&
                        Boolean(red.delivery_details.contact_email || red.delivery_details.note) && (
                          <div className="text-xs text-cyan-300 mt-1">
                            Delivery: {String(red.delivery_details.contact_email ?? '')}{' '}
                            {red.delivery_details.note
                              ? `— ${String(red.delivery_details.note)}`
                              : ''}
                          </div>
                        )}
                      {red.reward_code && (
                        <div className="text-xs font-mono font-bold text-emerald-300 mt-1">
                          Issued Code: {red.reward_code}
                        </div>
                      )}
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                        red.status === 'fulfilled'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : red.status === 'rejected'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {red.status}
                    </span>
                  </div>

                  {!isFinal && (
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center pt-1">
                      <input
                        type="text"
                        value={rewardCodes[red.id] ?? ''}
                        onChange={(e) =>
                          setRewardCodes((p) => ({ ...p, [red.id]: e.target.value }))
                        }
                        placeholder="Voucher / Coupon Code (optional)"
                        className="input-surface px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        value={notesMap[red.id] ?? ''}
                        onChange={(e) =>
                          setNotesMap((p) => ({ ...p, [red.id]: e.target.value }))
                        }
                        placeholder="Admin note to user..."
                        className="input-surface px-3 py-1.5 text-xs"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === red.id}
                          onClick={() => void handleReview(red.id, 'fulfilled')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" /> Fulfill
                        </button>
                        <button
                          type="button"
                          disabled={busyId === red.id}
                          onClick={() => void handleReview(red.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white text-xs font-semibold"
                        >
                          <X className="w-3.5 h-3.5" /> Reject &amp; Refund
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Admin Coin Wallet Adjustment + Store Catalog Manager */}
      {canEdit && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleGrant} className="card-surface p-5 space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Coins className="w-4 h-4 text-amber-400" />
              <span>Grant or Deduct Helper Coins (Does Not Alter Rank)</span>
            </h3>
            <select
              value={grantUserId || users[0]?.id || ''}
              onChange={(e) => setGrantUserId(e.target.value)}
              className="input-surface w-full px-3 py-2 text-xs"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  @{u.profile?.username ?? u.email} ({u.profile?.coin_balance ?? 0} Coins)
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                required
                value={grantDelta}
                onChange={(e) => setGrantDelta(e.target.value)}
                placeholder="Coins (+/-)"
                className="input-surface px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                minLength={5}
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder="Audit reason..."
                className="input-surface px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Apply Coin Adjustment
            </button>
          </form>

          <form onSubmit={handleCreateItem} className="card-surface p-5 space-y-3">
            <h3 className="font-bold text-sm flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-400" />
              <span>Add New Store Reward Item</span>
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder="slug (e.g. coupon-udemy)"
                className="input-surface px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Item Title"
                className="input-surface px-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              required
              minLength={5}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Reward description..."
              className="input-surface w-full px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as StoreItemCategory)}
                className="input-surface px-2.5 py-2 text-xs"
              >
                <option value="coupon">Coupon</option>
                <option value="voucher">Voucher</option>
                <option value="merch">Merch</option>
                <option value="profile_title">Title</option>
                <option value="card_skin">Card Skin</option>
                <option value="banner_theme">Theme</option>
                <option value="certificate">Certificate</option>
              </select>
              <input
                type="number"
                required
                min={10}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                placeholder="Coins"
                className="input-surface px-2.5 py-2 text-xs"
              />
              <select
                value={newMinRank}
                onChange={(e) => setNewMinRank(e.target.value as RankLevel)}
                className="input-surface px-2.5 py-2 text-xs"
              >
                <option value="Bronze Helper">Bronze+</option>
                <option value="Silver Helper">Silver+</option>
                <option value="Gold Helper">Gold+</option>
                <option value="Diamond Helper">Diamond+</option>
                <option value="Legend Helper">Legend+</option>
              </select>
              <input
                type="number"
                min={0}
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                placeholder="Stock"
                className="input-surface px-2.5 py-2 text-xs"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={newRequiresApproval}
                  onChange={(e) => setNewRequiresApproval(e.target.checked)}
                />
                <span>Requires Admin Review / Code</span>
              </label>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                Create Store Item
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Store Items List */}
      <div className="card-surface p-5 space-y-3">
        <h3 className="font-bold text-sm flex items-center gap-2">
          <ShoppingBag className="w-4 h-4 text-indigo-400" />
          <span>Store Catalog Items ({items.length})</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {items.map((item) => (
            <div
              key={item.id}
              className="elevated-surface p-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="font-bold truncate">{item.name}</div>
                <div className="text-[var(--text-muted)]">
                  {item.price_coins} Coins • {item.min_rank}
                </div>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => void onToggleItem(item)}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${
                    item.is_active
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {item.is_active ? 'Active' : 'Paused'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
