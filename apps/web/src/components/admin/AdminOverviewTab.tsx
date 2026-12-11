'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BadgeCheck,
  CheckCircle2,
  Download,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { AdminTab, OverviewData } from './types';

export function AdminOverviewTab({
  overview,
  refreshingSnapshots,
  onRefreshSnapshots,
  onNavigateTab,
}: {
  overview: OverviewData;
  refreshingSnapshots: boolean;
  onRefreshSnapshots: () => Promise<void>;
  onNavigateTab: (tab: AdminTab) => void;
}) {
  const [logQuery, setLogQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('all');

  const analytics = overview.analytics;
  const solvedRate =
    analytics.questions > 0
      ? Math.round(((analytics.solvedQuestions ?? 0) / analytics.questions) * 100)
      : 0;

  const uniqueActions = useMemo(
    () => Array.from(new Set(overview.recentLogs.map((l) => l.action))).slice(0, 14),
    [overview.recentLogs]
  );

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return overview.recentLogs.filter((log) => {
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.target_type.toLowerCase().includes(q) ||
        (log.reason ?? '').toLowerCase().includes(q) ||
        (log.actor?.username ?? '').toLowerCase().includes(q)
      );
    });
  }, [overview.recentLogs, logQuery, actionFilter]);

  const maxCatCount = useMemo(() => {
    const counts = (overview.topCategories ?? []).map((c) => c.question_count);
    return Math.max(1, ...counts);
  }, [overview.topCategories]);

  const exportAuditLogs = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `globalqa-audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statCards: Array<{
    label: string;
    val: string | number;
    sub: string;
    tab?: AdminTab;
    highlight?: 'rose' | 'amber' | 'emerald';
  }> = [
    { label: 'Total Users', val: analytics.users, sub: `${analytics.verifiedExperts ?? 0} verified experts`, tab: 'users' },
    { label: 'Active Questions', val: analytics.questions, sub: `${solvedRate}% solved rate`, tab: 'content' },
    { label: 'Live Answers', val: analytics.answers, sub: 'Moderated community answers', tab: 'content' },
    {
      label: 'Pending Reports',
      val: analytics.pendingReports,
      sub: analytics.pendingReports > 0 ? 'Needs review' : 'Queue clear',
      tab: 'reports',
      highlight: analytics.pendingReports > 0 ? 'rose' : 'emerald',
    },
    {
      label: 'Expert Applications',
      val: analytics.pendingExperts,
      sub: analytics.pendingExperts > 0 ? 'Awaiting credential check' : 'Queue clear',
      tab: 'experts',
      highlight: analytics.pendingExperts > 0 ? 'amber' : 'emerald',
    },
    {
      label: 'Open Appeals',
      val: analytics.pendingAppeals,
      sub: analytics.pendingAppeals > 0 ? 'Suspension reviews' : 'Queue clear',
      tab: 'reports',
      highlight: analytics.pendingAppeals > 0 ? 'amber' : 'emerald',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={() => m.tab && onNavigateTab(m.tab)}
            className="card-surface p-4 text-left hover:border-indigo-500/40 transition group"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--text-muted)]">{m.label}</span>
              {m.highlight === 'rose' && <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />}
              {m.highlight === 'amber' && <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />}
              {m.highlight === 'emerald' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
            </div>
            <div className="text-2xl font-bold mt-1 group-hover:text-indigo-400 transition">
              {m.val}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-1 truncate">{m.sub}</div>
          </button>
        ))}
      </div>

      {/* System Controls + Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Top Categories Activity */}
        <div className="card-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-400" />
              <span>Category Distribution</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('categories')}
              className="text-xs text-indigo-400 hover:underline"
            >
              Manage
            </button>
          </div>
          {(overview.topCategories ?? []).length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No category metrics yet.</p>
          ) : (
            <div className="space-y-2.5">
              {(overview.topCategories ?? []).map((cat) => {
                const pct = Math.max(4, Math.round((cat.question_count / maxCatCount) * 100));
                return (
                  <div key={cat.id} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium truncate">{cat.name}</span>
                      <span className="text-[var(--text-muted)]">{cat.question_count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/5 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${cat.question_count === 0 ? 3 : pct}%`,
                          backgroundColor: cat.color || '#6366f1',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Reputation Contributors */}
        <div className="card-surface p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-emerald-400" />
              <span>Top Contributors</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('reputation')}
              className="text-xs text-indigo-400 hover:underline"
            >
              Adjust Pts
            </button>
          </div>
          {(overview.topContributors ?? []).length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No contributors yet.</p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {(overview.topContributors ?? []).map((c, idx) => (
                <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/profile/${c.username}`}
                      className="font-semibold hover:text-indigo-400 truncate block"
                    >
                      #{idx + 1} {c.display_name}{' '}
                      <span className="text-[var(--text-muted)] font-normal">@{c.username}</span>
                    </Link>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {c.rank_level}
                      {c.contribution_tier === 'verified_expert' ? ' • Verified Expert' : ''}
                    </div>
                  </div>
                  <span className="font-bold text-indigo-400 shrink-0">{c.reputation_points} pts</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Operations & Leaderboard Sync */}
        <div className="card-surface p-5 space-y-4">
          <h2 className="font-bold text-sm flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>Platform Operations</span>
          </h2>
          <div className="elevated-surface p-3 space-y-1 text-xs">
            <div className="text-[var(--text-muted)]">Active Backend Engine</div>
            <div className="font-semibold">
              {overview.runtime?.backendMode === 'local'
                ? 'Local-PC PostgreSQL & Disk Storage'
                : 'Supabase Cloud PostgreSQL'}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Active Announcements: {analytics.activeAnnouncements ?? 0}
            </div>
          </div>
          <button
            type="button"
            disabled={refreshingSnapshots}
            onClick={() => void onRefreshSnapshots()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingSnapshots ? 'animate-spin' : ''}`} />
            <span>
              {refreshingSnapshots ? 'Refreshing Leaderboards...' : 'Refresh Leaderboard Snapshots'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            className="w-full px-4 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold hover:bg-white/5 transition"
          >
            Manage Platform Settings &amp; Banners
          </button>
        </div>
      </div>

      {/* Immutable Audit Log Explorer */}
      <div className="card-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-base flex items-center gap-2">
            <Activity className="w-4 h-4 text-indigo-400" />
            <span>Immutable Moderation &amp; Audit Logs</span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder="Search logs or @actor..."
                className="input-surface pl-8 pr-3 py-1.5 text-xs w-48"
              />
            </div>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="input-surface px-2.5 py-1.5 text-xs"
            >
              <option value="all">All actions</option>
              {uniqueActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={exportAuditLogs}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold hover:bg-white/5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">
            No matching audit log records found.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] text-xs max-h-[420px] overflow-y-auto">
            {filteredLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-semibold text-amber-300">{log.action}</span>{' '}
                  <span className="text-[var(--text-muted)]">({log.target_type})</span> —{' '}
                  <span>{log.reason || 'No note'}</span>
                </div>
                <div className="text-[var(--text-muted)]">
                  by @{log.actor?.username ?? 'system'} •{' '}
                  {new Date(log.created_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
