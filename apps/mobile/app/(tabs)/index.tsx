import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchQuestionsFeed, type FeedSort } from '@globalqa/supabase';
import type { Question } from '@globalqa/shared';
import { isMobileSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { useMobileAuth } from '../../src/context/MobileAuthContext';
import { MobileQuestionCard } from '../../src/components/QuestionCard';

const SORTS: Array<{ key: FeedSort; label: string }> = [
  { key: 'latest', label: 'Latest' },
  { key: 'popular', label: 'Popular' },
  { key: 'trending', label: 'Trending' },
  { key: 'unanswered', label: 'Unanswered' },
  { key: 'solved', label: 'Solved' },
];

export default function MobileHomeFeedScreen() {
  const router = useRouter();
  const { theme, t } = useMobileAuth();
  const [sort, setSort] = useState<FeedSort>('latest');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem('globalqa-onboarded').then((val) => {
      if (!val) {
        router.replace('/onboarding');
      }
    });
  }, [router]);

  const loadFeed = useCallback(async () => {
    if (!isMobileSupabaseConfigured()) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const list = await fetchQuestionsFeed(supabase, { sort, limit: 25 });
      setQuestions(list);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sort]);

  useEffect(() => {
    setLoading(true);
    void loadFeed();
  }, [loadFeed]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bgPrimary }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6, gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '600' }}>
            {t('app.tagline')}
          </Text>
          <Pressable onPress={() => router.push('/leaderboard')}>
            <Text style={{ color: theme.amber, fontSize: 13, fontWeight: '700' }}>🏆 Leaderboard</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {SORTS.map((s) => {
            const active = sort === s.key;
            return (
              <Pressable
                key={s.key}
                onPress={() => setSort(s.key)}
                style={{
                  backgroundColor: active ? 'rgba(99,102,241,0.2)' : theme.bgSecondary,
                  borderColor: active ? theme.accent : theme.border,
                  borderWidth: 1,
                  borderRadius: 999,
                  paddingHorizontal: 14,
                  paddingVertical: 7,
                }}
              >
                <Text
                  style={{
                    color: active ? theme.accent : theme.textSecondary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : (
        <FlatList
          data={questions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 14, gap: 12 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadFeed();
              }}
            />
          }
          renderItem={({ item }) => (
            <MobileQuestionCard
              question={item}
              onPress={() => router.push(`/question/${item.id}`)}
            />
          )}
          ListEmptyComponent={
            <View style={{ padding: 32, alignItems: 'center', gap: 8 }}>
              <Text style={{ color: theme.textMuted, textAlign: 'center' }}>
                {isMobileSupabaseConfigured()
                  ? 'No questions yet. Tap Ask below to start!'
                  : 'Configure EXPO_PUBLIC_SUPABASE_URL in apps/mobile/.env to connect.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}
