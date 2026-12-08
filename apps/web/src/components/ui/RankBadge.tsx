import React from 'react';
import { Award, BadgeCheck, Crown, Gem, Shield, ShieldCheck, Sparkles, User } from 'lucide-react';
import {
  CONTRIBUTION_TIER_META,
  getRankMetaByLevel,
  type ContributionTier,
  type RankLevel,
} from '@globalqa/shared';

export function RankBadge({
  rank,
  compact = false,
}: {
  rank: RankLevel;
  compact?: boolean;
}) {
  const meta = getRankMetaByLevel(rank);
  const Icon =
    rank === 'Legend Helper'
      ? Crown
      : rank === 'Diamond Helper'
      ? Gem
      : rank === 'Gold Helper'
      ? Award
      : rank === 'Silver Helper'
      ? ShieldCheck
      : Shield;

  return (
    <span
      title={meta.description}
      style={{
        color: meta.color,
        backgroundColor: meta.bgColor,
        borderColor: meta.borderColor,
      }}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold tracking-tight whitespace-nowrap"
    >
      <Icon className="w-3 h-3 shrink-0" />
      <span>{compact ? rank.replace(' Helper', '') : rank}</span>
    </span>
  );
}

export function ContributionTierBadge({ tier }: { tier: ContributionTier }) {
  const meta = CONTRIBUTION_TIER_META[tier];
  if (tier === 'normal_member') {
    return (
      <span
        title={meta.description}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-500/30 bg-slate-500/10 text-slate-400 text-[11px] font-medium whitespace-nowrap"
      >
        <User className="w-3 h-3" />
        <span>{meta.label}</span>
      </span>
    );
  }

  if (tier === 'experienced_contributor') {
    return (
      <span
        title={meta.description}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-indigo-400/40 bg-indigo-500/15 text-indigo-300 text-[11px] font-semibold whitespace-nowrap"
      >
        <Sparkles className="w-3 h-3" />
        <span>Experienced Contributor</span>
      </span>
    );
  }

  return (
    <span
      title={meta.description}
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold whitespace-nowrap"
    >
      <BadgeCheck className="w-3.5 h-3.5" />
      <span>Verified Expert</span>
    </span>
  );
}
