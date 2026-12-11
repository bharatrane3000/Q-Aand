'use client';

import React, { useState } from 'react';
import { Award, Check, Pencil, Power, Trash2, X } from 'lucide-react';
import type { AdminReputationTxRow, AdminUserRow, Badge, Category } from './types';

function toSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function AdminCategoriesTab({
  categories,
  canEdit,
  onCreate,
  onUpdate,
  onDelete,
}: {
  categories: Category[];
  canEdit: boolean;
  onCreate: (form: {
    name: string;
    slug: string;
    description: string;
    color: string;
    sort_order: number;
  }) => Promise<boolean>;
  onUpdate: (
    id: string,
    patch: Partial<{
      name: string;
      description: string;
      color: string;
      sort_order: number;
      is_active: boolean;
    }>
  ) => Promise<boolean>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [form, setForm] = useState({
    name: '',
    slug: '',
    description: '',
    color: '#6366f1',
    sort_order: categories.length + 1,
  });
  const [slugTouched, setSlugTouched] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({
    name: '',
    description: '',
    color: '#6366f1',
    sort_order: 0,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onCreate(form);
    if (ok) {
      setForm({
        name: '',
        slug: '',
        description: '',
        color: '#6366f1',
        sort_order: categories.length + 2,
      });
      setSlugTouched(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {canEdit && (
        <form onSubmit={handleSubmit} className="card-surface p-5 space-y-3 h-fit">
          <h2 className="font-bold text-sm">Add Category</h2>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => {
              const nextName = e.target.value;
              setForm((prev) => ({
                ...prev,
                name: nextName,
                slug: slugTouched ? prev.slug : toSlug(nextName),
              }));
            }}
            placeholder="Category Name"
            className="input-surface w-full px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              setForm({ ...form, slug: e.target.value });
            }}
            placeholder="slug-name"
            className="input-surface w-full px-3 py-2 text-xs font-mono"
          />
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Description"
            className="input-surface w-full px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--text-muted)]">Accent Color</span>
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="w-full h-9 rounded-lg bg-transparent border border-[var(--border-subtle)] cursor-pointer"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[var(--text-muted)]">Sort Order</span>
              <input
                type="number"
                min={0}
                max={999}
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
                className="input-surface w-full px-3 py-2 text-xs"
              />
            </label>
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            Create Category
          </button>
        </form>
      )}

      <div className={`${canEdit ? 'lg:col-span-2' : 'lg:col-span-3'} card-surface divide-y divide-[var(--border-subtle)]`}>
        {categories.map((c) => {
          const isEditing = editingId === c.id;
          return (
            <div key={c.id} className="p-4 space-y-3 text-xs">
              {isEditing ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={editDraft.name}
                      onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                      className="input-surface px-3 py-1.5 text-xs sm:col-span-2"
                    />
                    <div className="flex gap-2">
                      <input
                        type="color"
                        value={editDraft.color}
                        onChange={(e) => setEditDraft({ ...editDraft, color: e.target.value })}
                        className="w-12 h-8 rounded bg-transparent border border-[var(--border-subtle)]"
                      />
                      <input
                        type="number"
                        value={editDraft.sort_order}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, sort_order: Number(e.target.value) })
                        }
                        className="input-surface w-full px-2 py-1 text-xs"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={editDraft.description}
                    onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })}
                    className="input-surface w-full px-3 py-1.5 text-xs"
                    placeholder="Description"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await onUpdate(c.id, editDraft);
                        if (ok) setEditingId(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                    >
                      <Check className="w-3.5 h-3.5" /> Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)]"
                    >
                      <X className="w-3.5 h-3.5" /> Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: c.color || '#6366f1' }}
                    />
                    <div>
                      <div className="font-semibold flex items-center gap-2">
                        <span>{c.name}</span>
                        {!c.is_active && (
                          <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] text-[var(--text-muted)]">
                            INACTIVE
                          </span>
                        )}
                      </div>
                      <div className="text-[var(--text-muted)]">
                        /{c.slug} • {c.question_count} questions • order #{c.sort_order}
                      </div>
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(c.id);
                          setEditDraft({
                            name: c.name,
                            description: c.description ?? '',
                            color: c.color || '#6366f1',
                            sort_order: c.sort_order ?? 0,
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-500/15 text-indigo-300"
                      >
                        <Pencil className="w-3 h-3" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void onUpdate(c.id, { is_active: !c.is_active })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500/15 text-amber-300"
                      >
                        <Power className="w-3 h-3" /> {c.is_active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDelete(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-500/15 text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const REP_PRESETS = [
  { label: 'Spam (-50)', event_type: 'penalty_spam', points: -50, reason: 'Confirmed spam submission' },
  { label: 'Fake Votes (-100)', event_type: 'penalty_fake_votes', points: -100, reason: 'Confirmed fake voting activity' },
  { label: 'Vote Manip (-150)', event_type: 'penalty_vote_manipulation', points: -150, reason: 'Vote manipulation enforcement' },
  { label: 'Helpful (+15)', event_type: 'admin_adjustment', points: 15, reason: 'Staff recognition for verified helpful contribution' },
];

export function AdminReputationTab({
  users,
  ledger,
  canEdit,
  selectedUserId,
  onApplyAdjustment,
}: {
  users: AdminUserRow[];
  ledger: AdminReputationTxRow[];
  canEdit: boolean;
  selectedUserId?: string;
  onApplyAdjustment: (form: {
    user_id: string;
    event_type: string;
    points_delta: number;
    reason: string;
  }) => Promise<boolean>;
}) {
  const [userSearch, setUserSearch] = useState('');
  const [form, setForm] = useState({
    user_id: selectedUserId || '',
    event_type: 'penalty_spam',
    points_delta: -50,
    reason: '',
  });

  React.useEffect(() => {
    if (selectedUserId) {
      setForm((prev) => ({ ...prev, user_id: selectedUserId }));
    }
  }, [selectedUserId]);

  const matchingUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (u.profile?.username ?? '').toLowerCase().includes(q) ||
      (u.profile?.display_name ?? '').toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await onApplyAdjustment(form);
    if (ok) {
      setForm((prev) => ({ ...prev, reason: '' }));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
      <form onSubmit={handleSubmit} className="lg:col-span-2 card-surface p-5 space-y-4 h-fit">
        <div>
          <h2 className="font-bold text-base flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" />
            <span>Reputation &amp; Penalty Control</span>
          </h2>
          {!canEdit && (
            <p className="text-xs text-amber-300 mt-1">
              Administrator privileges are required to modify reputation balances.
            </p>
          )}
        </div>

        <input
          type="text"
          value={userSearch}
          onChange={(e) => setUserSearch(e.target.value)}
          placeholder="Filter users list..."
          className="input-surface w-full px-3 py-1.5 text-xs"
        />

        <select
          required
          disabled={!canEdit}
          value={form.user_id}
          onChange={(e) => setForm({ ...form, user_id: e.target.value })}
          className="input-surface w-full px-3 py-2 text-xs"
        >
          <option value="">Select target user...</option>
          {matchingUsers.map((u) => (
            <option key={u.id} value={u.id}>
              @{u.profile?.username ?? u.email} ({u.profile?.reputation_points ?? 0} pts •{' '}
              {u.profile?.rank_level ?? 'Bronze'})
            </option>
          ))}
        </select>

        <div className="flex flex-wrap gap-1.5">
          {REP_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              disabled={!canEdit}
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  event_type: p.event_type,
                  points_delta: p.points,
                  reason: p.reason,
                }))
              }
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-semibold"
            >
              {p.label}
            </button>
          ))}
        </div>

        <select
          disabled={!canEdit}
          value={form.event_type}
          onChange={(e) => setForm({ ...form, event_type: e.target.value })}
          className="input-surface w-full px-3 py-2 text-xs"
        >
          <option value="penalty_spam">Penalty: Confirmed Spam</option>
          <option value="penalty_fake_votes">Penalty: Fake Votes</option>
          <option value="penalty_self_vote">Penalty: Self-Voting Attempt</option>
          <option value="penalty_vote_manipulation">Penalty: Vote Manipulation</option>
          <option value="penalty_duplicate_abuse">Penalty: Duplicate Abuse</option>
          <option value="penalty_malicious">Penalty: Confirmed Malicious Activity</option>
          <option value="admin_adjustment">Manual Admin Adjustment</option>
        </select>

        <input
          type="number"
          required
          disabled={!canEdit}
          value={form.points_delta}
          onChange={(e) => setForm({ ...form, points_delta: Number(e.target.value) })}
          className="input-surface w-full px-3 py-2 text-xs"
        />

        <input
          type="text"
          required
          disabled={!canEdit}
          minLength={5}
          value={form.reason}
          onChange={(e) => setForm({ ...form, reason: e.target.value })}
          placeholder="Mandatory audit reason (min 5 chars)..."
          className="input-surface w-full px-3 py-2 text-xs"
        />

        <button
          type="submit"
          disabled={!canEdit}
          className="w-full px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold"
        >
          Apply Auditable Transaction
        </button>
      </form>

      {/* Auditable Ledger */}
      <div className="lg:col-span-3 card-surface p-5 space-y-3">
        <h2 className="font-bold text-sm">Recent Reputation Audit Ledger</h2>
        {ledger.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-6 text-center">
            No reputation transactions recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] text-xs max-h-[480px] overflow-y-auto">
            {ledger.map((tx) => (
              <div key={tx.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold">
                    @{tx.user?.username ?? tx.user_id.slice(0, 8)}{' '}
                    <span className="text-[var(--text-muted)] font-normal">• {tx.event_type}</span>
                  </div>
                  <div className="text-[var(--text-muted)] truncate">
                    {tx.reason || 'Automatic contribution reward'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`font-bold ${
                      tx.points_delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {tx.points_delta >= 0 ? `+${tx.points_delta}` : tx.points_delta} pts
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Bal: {tx.balance_after} • {new Date(tx.created_at).toLocaleDateString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminBadgesTab({
  badges,
  users,
  canEdit,
  onCreateBadge,
  onAwardBadge,
  onToggleBadgeActive,
}: {
  badges: Badge[];
  users: AdminUserRow[];
  canEdit: boolean;
  onCreateBadge: (form: {
    slug: string;
    name: string;
    description: string;
    tier: string;
    color: string;
  }) => Promise<boolean>;
  onAwardBadge: (form: { userId: string; badgeSlug: string; reason: string }) => Promise<boolean>;
  onToggleBadgeActive: (badge: Badge) => Promise<void>;
}) {
  const [badgeForm, setBadgeForm] = useState({
    slug: '',
    name: '',
    description: '',
    tier: 'special',
    color: '#f59e0b',
  });
  const [awardForm, setAwardForm] = useState({
    userId: '',
    badgeSlug: '',
    reason: 'Recognized community contribution',
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="space-y-4">
        {canEdit && (
          <>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await onCreateBadge(badgeForm);
                if (ok) {
                  setBadgeForm({
                    slug: '',
                    name: '',
                    description: '',
                    tier: 'special',
                    color: '#f59e0b',
                  });
                }
              }}
              className="card-surface p-4 space-y-3"
            >
              <h2 className="font-bold text-sm">Create Custom Badge</h2>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Slug (e.g. top-mentor)"
                  value={badgeForm.slug}
                  onChange={(e) => setBadgeForm({ ...badgeForm, slug: e.target.value })}
                  className="input-surface w-full px-3 py-2 text-xs font-mono"
                />
                <input
                  type="text"
                  required
                  placeholder="Badge Name"
                  value={badgeForm.name}
                  onChange={(e) => setBadgeForm({ ...badgeForm, name: e.target.value })}
                  className="input-surface w-full px-3 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Description"
                value={badgeForm.description}
                onChange={(e) => setBadgeForm({ ...badgeForm, description: e.target.value })}
                className="input-surface w-full px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2 text-xs">
                <select
                  value={badgeForm.tier}
                  onChange={(e) => setBadgeForm({ ...badgeForm, tier: e.target.value })}
                  className="input-surface px-3 py-2 text-xs"
                >
                  <option value="special">special</option>
                  <option value="bronze">bronze</option>
                  <option value="silver">silver</option>
                  <option value="gold">gold</option>
                  <option value="diamond">diamond</option>
                  <option value="legend">legend</option>
                </select>
                <input
                  type="color"
                  value={badgeForm.color}
                  onChange={(e) => setBadgeForm({ ...badgeForm, color: e.target.value })}
                  className="w-full h-9 rounded-lg bg-transparent border border-[var(--border-subtle)] cursor-pointer"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
              >
                Create Badge
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onAwardBadge(awardForm);
              }}
              className="card-surface p-4 space-y-3"
            >
              <h2 className="font-bold text-sm">Award Badge to User</h2>
              <select
                required
                value={awardForm.userId}
                onChange={(e) => setAwardForm({ ...awardForm, userId: e.target.value })}
                className="input-surface w-full px-3 py-2 text-xs"
              >
                <option value="">Select user...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    @{u.profile?.username ?? u.email}
                  </option>
                ))}
              </select>
              <select
                required
                value={awardForm.badgeSlug}
                onChange={(e) => setAwardForm({ ...awardForm, badgeSlug: e.target.value })}
                className="input-surface w-full px-3 py-2 text-xs"
              >
                <option value="">Select badge...</option>
                {badges
                  .filter((b) => b.is_active)
                  .map((b) => (
                    <option key={b.id} value={b.slug}>
                      {b.name} ({b.tier})
                    </option>
                  ))}
              </select>
              <input
                type="text"
                required
                value={awardForm.reason}
                onChange={(e) => setAwardForm({ ...awardForm, reason: e.target.value })}
                placeholder="Award reason..."
                className="input-surface w-full px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                Award Badge
              </button>
            </form>
          </>
        )}
      </div>

      <div className="card-surface p-4 space-y-2">
        <h2 className="font-bold text-sm">Platform Badges ({badges.length})</h2>
        <div className="space-y-2 max-h-[520px] overflow-y-auto">
          {badges.map((b) => (
            <div key={b.id} className="elevated-surface p-3 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: b.color || '#f59e0b' }}
                />
                <div className="min-w-0">
                  <div className="font-bold flex items-center gap-1.5">
                    <span className="truncate">{b.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-white/10 uppercase text-[10px]">
                      {b.tier}
                    </span>
                    {!b.is_active && <span className="text-rose-300 text-[10px]">DISABLED</span>}
                  </div>
                  <div className="text-[var(--text-muted)]">{b.description}</div>
                </div>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => void onToggleBadgeActive(b)}
                  className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 shrink-0"
                >
                  {b.is_active ? 'Disable' : 'Enable'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
