import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { getNextRankProgress } from '@globalqa/shared';
import { useMobileAuth } from '../../src/context/MobileAuthContext';
import { MobileRankBadge, MobileTierBadge } from '../../src/components/RankBadge';
import { MobileRankIdCard } from '../../src/components/MobileRankIdCard';

export default function MobileProfileTabScreen() {
  const router = useRouter();
  const { userId, profile, theme, signOut } = useMobileAuth();

  if (!userId || !profile) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 }}>
        <Text style={{ color: theme.textPrimary, fontSize: 18, fontWeight: '700' }}>
          Join GlobalQA Community
        </Text>
        <Pressable
          onPress={() => router.push('/login')}
          style={{ backgroundColor: theme.accent, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Sign In / Register</Text>
        </Pressable>
      </View>
    );
  }

  const progress = getNextRankProgress(profile.reputation_points);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bgPrimary }}
      contentContainerStyle={{ padding: 16, gap: 14 }}
    >
      <View
        style={{
          backgroundColor: theme.bgSecondary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 14,
          padding: 16,
          gap: 10,
        }}
      >
        <Text style={{ color: theme.textPrimary, fontSize: 22, fontWeight: '800' }}>
          {profile.display_name}
        </Text>
        <Text style={{ color: theme.textMuted }}>@{profile.username}</Text>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <MobileRankBadge rank={profile.rank_level} />
          <MobileTierBadge tier={profile.contribution_tier} />
          {profile.equipped_title ? (
            <View
              style={{
                borderColor: 'rgba(251,191,36,0.45)',
                backgroundColor: 'rgba(251,191,36,0.14)',
                borderWidth: 1,
                borderRadius: 999,
                paddingHorizontal: 8,
                paddingVertical: 2,
              }}
            >
              <Text style={{ color: theme.amber, fontSize: 11, fontWeight: '700' }}>
                ★ {profile.equipped_title}
              </Text>
            </View>
          ) : null}
        </View>
        {profile.bio ? <Text style={{ color: theme.textSecondary }}>{profile.bio}</Text> : null}
        <Text style={{ color: theme.emerald, fontWeight: '700', fontSize: 15 }}>
          {profile.reputation_points.toLocaleString()} Reputation Points
        </Text>
        <Text style={{ color: theme.amber, fontWeight: '800', fontSize: 14 }}>
          🪙 {(profile.coin_balance ?? 0).toLocaleString()} Helper Coins (Spendable)
        </Text>
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>
          {progress.nextRank
            ? `${progress.pointsToNext} pts until ${progress.nextRank.level}`
            : 'Legend Helper Achieved!'}
        </Text>
      </View>

      <MobileRankIdCard profile={profile} theme={theme} />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[
          { label: 'Questions', val: profile.questions_count },
          { label: 'Answers', val: profile.answers_count },
          { label: 'Best', val: profile.best_answers_count },
        ].map((s) => (
          <View
            key={s.label}
            style={{
              flex: 1,
              backgroundColor: theme.bgSecondary,
              borderColor: theme.border,
              borderWidth: 1,
              borderRadius: 12,
              padding: 12,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: theme.textPrimary, fontSize: 18, fontWeight: '800' }}>{s.val}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 11 }}>{s.label}</Text>
          </View>
        ))}
      </View>

      {[
        { label: '🛒 Reward Store & Skins (Spend Coins)', route: '/store' },
        { label: '🏆 Global Leaderboard', route: '/leaderboard' },
        { label: '💬 Private Messages', route: '/messages' },
        { label: '⚙️ Account & Language Settings', route: '/settings' },
      ].map((item) => (
        <Pressable
          key={item.route}
          onPress={() => router.push(item.route as never)}
          style={{
            backgroundColor: theme.bgSecondary,
            borderColor: theme.border,
            borderWidth: 1,
            borderRadius: 12,
            padding: 15,
          }}
        >
          <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>{item.label}</Text>
        </Pressable>
      ))}

      <Pressable
        onPress={() => void signOut()}
        style={{
          backgroundColor: 'rgba(244,63,94,0.14)',
          borderColor: 'rgba(244,63,94,0.4)',
          borderWidth: 1,
          borderRadius: 12,
          padding: 14,
          alignItems: 'center',
        }}
      >
        <Text style={{ color: theme.rose, fontWeight: '700' }}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}
