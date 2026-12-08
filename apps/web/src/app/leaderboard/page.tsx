import React from 'react';
import Link from 'next/link';
import { Award, Globe, ShieldCheck, Trophy } from 'lucide-react';
import {
  INITIAL_CATEGORIES,
  type Category,
  type LeaderboardEntry,
  type LeaderboardPeriod,
  type LeaderboardScope,
} from '@globalqa/shared';
import { fetchCategories, fetchLeaderboard } from '@globalqa/supabase';
import { createServerSupabaseClient, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { ContributionTierBadge, RankBadge } from '@/components/ui/RankBadge';

export const dynamic = 'force-dynamic';

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; scope?: string; value?: string }>;
}) {
  const { period: rawPeriod = 'all_time', scope: rawScope = 'global', value = 'all' } =
    await searchParams;

  const period: LeaderboardPeriod =
    rawPeriod === 'weekly' || rawPeriod === 'monthly' ? rawPeriod : 'all_time';
  const scope: LeaderboardScope =
    rawScope === 'category' ||
    rawScope === 'country' ||
    rawScope === 'experts' ||
    rawScope === 'problem_solvers'
      ? rawScope
      : 'global';

  let entries: LeaderboardEntry[] = [];
  let categories: Array<{ slug: string; name: string }> = INITIAL_CATEGORIES.map((c) => ({
    slug: c.slug,
    name: c.name,
  }));

  if (isServerSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const [lb, cats] = await Promise.all([
        fetchLeaderboard(supabase, period, scope, value, 50),
        fetchCategories(supabase),
      ]);
      entries = lb;
      if (cats.length > 0) {
        categories = (cats as Category[]).map((c) => ({ slug: c.slug, name: c.name }));
      }
    } catch {
      entries = [];
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Trophy className="w-6 h-6 text-amber-400" />
              <span>Global Leaderboards</span>
            </h1>
            <p className="text-sm text-[var(--text-muted)]">
              Monthly and weekly rankings reset cleanly each period while lifetime reputation never resets.
            </p>
          </div>
        </div>

        {/* Period & Scope Controls */}
        <div className="card-surface p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] mr-1">Timeframe:</span>
            {[
              { key: 'all_time', label: 'All-Time Lifetime' },
              { key: 'monthly', label: 'This Month' },
              { key: 'weekly', label: 'This Week' },
            ].map((p) => (
              <Link
                key={p.key}
                href={`/leaderboard?period=${p.key}&scope=${scope}&value=${encodeURIComponent(value)}`}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                  period === p.key
                    ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/45'
                    : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {p.label}
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-muted)] mr-1">Board:</span>
            {[
              { key: 'global', label: 'Global', icon: Globe },
              { key: 'experts', label: 'Top Experts', icon: ShieldCheck },
              { key: 'problem_solvers', label: 'Top Problem Solvers', icon: Award },
              { key: 'category', label: 'By Category', icon: Trophy },
              { key: 'country', label: 'By Country', icon: Globe },
            ].map((s) => {
              const Icon = s.icon;
              const defaultVal =
                s.key === 'category'
                  ? categories[0]?.slug ?? 'programming'
                  : s.key === 'country'
                  ? 'India'
                  : 'all';
              return (
                <Link
                  key={s.key}
                  href={`/leaderboard?period=${period}&scope=${s.key}&value=${encodeURIComponent(
                    scope === s.key ? value : defaultVal
                  )}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                    scope === s.key
                      ? 'bg-emerald-600/20 text-emerald-300 border-emerald-500/45'
                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{s.label}</span>
                </Link>
              );
            })}
          </div>

          {scope === 'category' && (
            <form method="GET" action="/leaderboard" className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="period" value={period} />
              <input type="hidden" name="scope" value="category" />
              <select name="value" defaultValue={value} className="input-surface px-3 py-1.5 text-xs">
                {categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
              >
                Apply
              </button>
            </form>
          )}

          {scope === 'country' && (
            <form method="GET" action="/leaderboard" className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="period" value={period} />
              <input type="hidden" name="scope" value="country" />
              <input
                type="text"
                name="value"
                defaultValue={value === 'all' ? 'India' : value}
                placeholder="Enter country name (e.g. India, USA)"
                className="input-surface px-3 py-1.5 text-xs w-64"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
              >
                Filter Country
              </button>
            </form>
          )}
        </div>

        {/* Leaderboard Table */}
        <div className="card-surface overflow-x-auto">
          {entries.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--text-muted)]">
              No leaderboard rankings found for this filter yet.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Contributor</th>
                  <th className="py-3 px-4">Rank &amp; Tier</th>
                  <th className="py-3 px-4 text-right">
                    {period === 'all_time' ? 'Reputation' : 'Period Pts'}
                  </th>
                  <th className="py-3 px-4 text-right">Lifetime</th>
                  <th className="py-3 px-4 text-right">Best Answers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {entries.map((row) => (
                  <tr key={row.user_id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4 font-bold text-[var(--text-muted)]">
                      #{row.rank_position}
                    </td>
                    <td className="py-3 px-4">
                      <Link
                        href={`/profile/${row.username}`}
                        className="flex items-center gap-2.5"
                      >
                        <Avatar src={row.avatar_url} name={row.display_name} size={32} />
                        <div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {row.display_name}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            @{row.username}
                            {row.country ? ` • ${row.country}` : ''}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        <RankBadge rank={row.rank_level} compact />
                        <ContributionTierBadge tier={row.contribution_tier} />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-emerald-400">
                      {Number(row.period_points).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-[var(--text-secondary)]">
                      {row.lifetime_reputation.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right text-xs font-semibold">
                      {row.best_answers_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </AppShell>
  );
}
