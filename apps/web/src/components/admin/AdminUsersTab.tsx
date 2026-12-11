'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Award, Search, ShieldCheck } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import type { AdminUserRow } from './types';

type UserFilter = 'all' | 'staff' | 'experts' | 'restricted';

export function AdminUsersTab({
  users,
  currentRole,
  onSetRole,
  onRequestStatusChange,
  onQuickPenalty,
}: {
  users: AdminUserRow[];
  currentRole: 'admin' | 'moderator';
  onSetRole: (userId: string, role: 'user' | 'moderator' | 'admin') => Promise<void>;
  onRequestStatusChange: (
    user: AdminUserRow,
    status: 'active' | 'suspended' | 'banned'
  ) => void;
  onQuickPenalty: (userId: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'staff' && u.role !== 'admin' && u.role !== 'moderator') return false;
      if (filter === 'experts' && u.profile?.contribution_tier !== 'verified_expert') return false;
      if (filter === 'restricted' && u.account_status === 'active') return false;
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.profile?.username ?? '').toLowerCase().includes(q) ||
        (u.profile?.display_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [users, query, filter]);

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by username, name, or email..."
            className="input-surface w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['all', `All (${users.length})`],
              ['staff', 'Staff (Admin/Mod)'],
              ['experts', 'Verified Experts'],
              ['restricted', 'Suspended / Banned'],
            ] as Array<[UserFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-xl font-semibold border transition ${
                filter === key
                  ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-300'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Users Table */}
      <div className="card-surface overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
              <th className="p-3">User</th>
              <th className="p-3">Role</th>
              <th className="p-3">Status</th>
              <th className="p-3">Reputation &amp; Tier</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-6 text-center text-[var(--text-muted)]">
                  No users match your search filter.
                </td>
              </tr>
            ) : (
              filtered.map((u) => (
                <tr key={u.id} className="hover:bg-white/[0.02]">
                  <td className="p-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        src={u.profile?.avatar_url}
                        name={u.profile?.display_name ?? u.email}
                        size={32}
                      />
                      <div>
                        <div className="font-semibold flex items-center gap-1.5">
                          {u.profile?.username ? (
                            <Link
                              href={`/profile/${u.profile.username}`}
                              className="hover:text-indigo-400"
                            >
                              {u.profile.display_name}
                            </Link>
                          ) : (
                            <span>{u.email}</span>
                          )}
                          {u.profile?.contribution_tier === 'verified_expert' && (
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                        </div>
                        <div className="text-[var(--text-muted)]">
                          @{u.profile?.username ?? 'pending'} • {u.email}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3">
                    {currentRole === 'admin' ? (
                      <select
                        value={u.role}
                        onChange={(e) =>
                          void onSetRole(u.id, e.target.value as 'user' | 'moderator' | 'admin')
                        }
                        className="input-surface px-2 py-1 text-xs"
                      >
                        <option value="user">user</option>
                        <option value="moderator">moderator</option>
                        <option value="admin">admin</option>
                      </select>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-white/10 uppercase">{u.role}</span>
                    )}
                  </td>
                  <td className="p-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold uppercase text-[10px] ${
                        u.account_status === 'active'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : u.account_status === 'suspended'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {u.account_status}
                    </span>
                    {u.suspension_reason && u.account_status !== 'active' && (
                      <div className="text-[11px] text-[var(--text-muted)] mt-1 max-w-[180px] truncate">
                        {u.suspension_reason}
                      </div>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="font-semibold text-indigo-300">
                      {u.profile?.reputation_points ?? 0} pts
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {u.profile?.rank_level ?? 'Bronze Helper'}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {u.account_status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => onRequestStatusChange(u, 'active')}
                          className="px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                        >
                          Activate
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRequestStatusChange(u, 'suspended')}
                        className="px-2 py-1 rounded bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                      >
                        Suspend
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestStatusChange(u, 'banned')}
                        className="px-2 py-1 rounded bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
                      >
                        Ban
                      </button>
                      {currentRole === 'admin' && (
                        <button
                          type="button"
                          onClick={() => onQuickPenalty(u.id)}
                          title="Adjust Reputation / Penalty"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25"
                        >
                          <Award className="w-3 h-3" /> Pts
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
