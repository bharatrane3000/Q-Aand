import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { LeaderboardEntry, LeaderboardPeriod, LeaderboardScope } from '@globalqa/shared';
import { fetchLeaderboard } from '@globalqa/supabase';
import { isMobileSupabaseConfigured, supabase } from '../src/lib/supabase';
import { useMobileAuth } from '../src/context/MobileAuthContext';
import { MobileRankBadge } from '../src/components/RankBadge';

export default function MobileLeaderboardScreen() {
  const router = useRouter();
  const { theme } = useMobileAuth();
  const [period, setPeriod] = useState<LeaderboardPeriod>('all_time');
  const [scope, setScope] = useState<LeaderboardScope>('global');
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isMobileSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void fetchLeaderboard(supabase, period, scope, 'all', 30)
      .then(setRows)
      .finally(() => setLoading(false));
  }, [period, scope]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bgPrimary, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['all_time', 'monthly', 'weekly'] as const).map((p) => (
          <Pressable
            key={p}
            onPress={() => setPeriod(p)}
            style={{
              backgroundColor: period === p ? theme.accent : theme.bgSecondary,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 7,
            }}
          >
            <Text style={{ color: period === p ? '#fff' : theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
              {p === 'all_time' ? 'All-Time' : p === 'monthly' ? 'Monthly' : 'Weekly'}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['global', 'experts', 'problem_solvers'] as const).map((s) => (
          <Pressable
            key={s}
            onPress={() => setScope(s)}
            style={{
              backgroundColor: scope === s ? 'rgba(16,185,129,0.22)' : theme.bgSecondary,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 7,
            }}
          >
            <Text style={{ color: scope === s ? theme.emerald : theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
              {s === 'global' ? 'Global' : s === 'experts' ? 'Experts' : 'Top Solvers'}
            </Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.user_id}
          contentContainerStyle={{ gap: 8 }}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push(`/user/${item.username}`)}
              style={{
                backgroundColor: theme.bgSecondary,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 12,
                padding: 12,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <View style={{ gap: 4 }}>
                <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
                  #{item.rank_position} {item.display_name}
                </Text>
                <MobileRankBadge rank={item.rank_level} />
              </View>
              <Text style={{ color: theme.emerald, fontWeight: '800', fontSize: 15 }}>
                {item.period_points} pts
              </Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
