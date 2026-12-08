import React from 'react';
import { Text, View } from 'react-native';
import {
  CONTRIBUTION_TIER_META,
  getRankMetaByLevel,
  type ContributionTier,
  type RankLevel,
} from '@globalqa/shared';

export function MobileRankBadge({ rank }: { rank: RankLevel }) {
  const meta = getRankMetaByLevel(rank);
  return (
    <View
      style={{
        backgroundColor: meta.bgColor,
        borderColor: meta.borderColor,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
      }}
    >
      <Text style={{ color: meta.color, fontSize: 11, fontWeight: '700' }}>
        {rank}
      </Text>
    </View>
  );
}

export function MobileTierBadge({ tier }: { tier: ContributionTier }) {
  const meta = CONTRIBUTION_TIER_META[tier];
  const color =
    tier === 'verified_expert'
      ? '#10b981'
      : tier === 'experienced_contributor'
      ? '#818cf8'
      : '#94a3b8';

  return (
    <View
      style={{
        borderColor: `${color}55`,
        backgroundColor: `${color}20`,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
      }}
    >
      <Text style={{ color, fontSize: 11, fontWeight: '600' }}>{meta.label}</Text>
    </View>
  );
}
