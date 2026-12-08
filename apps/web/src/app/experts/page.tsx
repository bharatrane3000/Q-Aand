import React from 'react';
import Link from 'next/link';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import type { Profile } from '@globalqa/shared';
import { createServerSupabaseClient, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { ContributionTierBadge, RankBadge } from '@/components/ui/RankBadge';

export const dynamic = 'force-dynamic';

export default async function ExpertsDirectoryPage() {
  let experts: Profile[] = [];
  if (isServerSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('contribution_tier', 'verified_expert')
        .order('reputation_points', { ascending: false })
        .limit(60);
      experts = (data ?? []) as Profile[];
    } catch {
      experts = [];
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="card-surface p-6 flex flex-wrap items-center justify-between gap-4 border-emerald-500/35">
          <div className="space-y-1 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
              <ShieldCheck className="w-4 h-4" /> Independently Credential-Reviewed
            </div>
            <h1 className="text-2xl font-bold">Verified Experts Directory</h1>
            <p className="text-sm text-[var(--text-muted)]">
              Verified Experts have submitted supporting credentials reviewed by platform moderators. High reputation alone earns Experienced Contributor status and never auto-labels anyone as a verified professional.
            </p>
          </div>
          <Link
            href="/settings?tab=expert"
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition"
          >
            Apply for Verification
          </Link>
        </div>

        {experts.length === 0 ? (
          <div className="card-surface p-10 text-center space-y-2">
            <BadgeCheck className="w-10 h-10 text-emerald-400 mx-auto" />
            <h2 className="text-lg font-semibold">No Verified Experts Listed Yet</h2>
            <p className="text-sm text-[var(--text-muted)]">
              Apply in Settings → Expert Verification to submit credentials for review.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {experts.map((expert) => (
              <Link
                key={expert.id}
                href={`/profile/${expert.username}`}
                className="card-surface p-5 hover:border-emerald-500/50 transition space-y-3"
              >
                <div className="flex items-center gap-3">
                  <Avatar src={expert.avatar_url} name={expert.display_name} size={48} />
                  <div className="min-w-0">
                    <div className="font-bold text-base truncate">{expert.display_name}</div>
                    <div className="text-xs text-[var(--text-muted)]">@{expert.username}</div>
                  </div>
                </div>
                {expert.expert_headline && (
                  <p className="text-xs font-semibold text-emerald-300">{expert.expert_headline}</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <ContributionTierBadge tier="verified_expert" />
                  <RankBadge rank={expert.rank_level} compact />
                </div>
                {expert.category_expertise?.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {expert.category_expertise.map((cat) => (
                      <span key={cat} className="text-[11px] px-2 py-0.5 rounded bg-white/5 text-[var(--text-secondary)]">
                        {cat}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex justify-between text-xs text-[var(--text-muted)] pt-2 border-t border-[var(--border-subtle)]">
                  <span>{expert.reputation_points.toLocaleString()} pts</span>
                  <span>{expert.best_answers_count} best answers</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
