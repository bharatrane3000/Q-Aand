import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { fetchCategories, fetchQuestionsFeed } from '@globalqa/supabase';
import type { Category, Profile, Question } from '@globalqa/shared';
import { isMobileSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { useMobileAuth } from '../../src/context/MobileAuthContext';
import { MobileQuestionCard } from '../../src/components/QuestionCard';
import { MobileRankBadge, MobileTierBadge } from '../../src/components/RankBadge';

export default function MobileExploreScreen() {
  const router = useRouter();
  const { theme } = useMobileAuth();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'questions' | 'experts' | 'users'>('questions');
  const [categorySlug, setCategorySlug] = useState<string>('all');
  const [categories, setCategories] = useState<Category[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isMobileSupabaseConfigured()) return;
    void fetchCategories(supabase).then(setCategories);
  }, []);

  const runSearch = useCallback(async () => {
    if (!isMobileSupabaseConfigured()) return;
    setLoading(true);
    try {
      if (tab === 'questions') {
        const res = await fetchQuestionsFeed(supabase, {
          search: query,
          categorySlug,
          limit: 25,
        });
        setQuestions(res);
      } else {
        let pQ = supabase
          .from('profiles')
          .select('*')
          .order('reputation_points', { ascending: false })
          .limit(30);
        if (tab === 'experts') pQ = pQ.eq('contribution_tier', 'verified_expert');
        if (query.trim()) {
          pQ = pQ.or(
            `username.ilike.%${query.trim()}%,display_name.ilike.%${query.trim()}%,expert_headline.ilike.%${query.trim()}%`
          );
        }
        const { data } = await pQ;
        setProfiles((data ?? []) as Profile[]);
      }
    } finally {
      setLoading(false);
    }
  }, [tab, query, categorySlug]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bgPrimary, padding: 14, gap: 10 }}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => void runSearch()}
        placeholder="Search questions, users, or verified experts..."
        placeholderTextColor={theme.textMuted}
        style={{
          backgroundColor: theme.bgSecondary,
          color: theme.textPrimary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 12,
        }}
      />

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['questions', 'experts', 'users'] as const).map((item) => (
          <Pressable
            key={item}
            onPress={() => setTab(item)}
            style={{
              backgroundColor: tab === item ? theme.accent : theme.bgSecondary,
              borderRadius: 999,
              paddingHorizontal: 14,
              paddingVertical: 7,
            }}
          >
            <Text
              style={{
                color: tab === item ? '#fff' : theme.textSecondary,
                fontSize: 12,
                fontWeight: '700',
                textTransform: 'capitalize',
              }}
            >
              {item}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'questions' && categories.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ maxHeight: 38 }}
          contentContainerStyle={{ gap: 6 }}
        >
          <Pressable
            onPress={() => setCategorySlug('all')}
            style={{
              backgroundColor: categorySlug === 'all' ? 'rgba(99,102,241,0.2)' : theme.bgSecondary,
              borderColor: theme.border,
              borderWidth: 1,
              borderRadius: 8,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}
          >
            <Text style={{ color: theme.textPrimary, fontSize: 11, fontWeight: '600' }}>All</Text>
          </Pressable>
          {categories.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => setCategorySlug(c.slug)}
              style={{
                backgroundColor:
                  categorySlug === c.slug ? 'rgba(99,102,241,0.2)' : theme.bgSecondary,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
            >
              <Text style={{ color: theme.textPrimary, fontSize: 11 }}>{c.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {loading ? (
        <ActivityIndicator color={theme.accent} style={{ marginTop: 24 }} />
      ) : tab === 'questions' ? (
        <FlatList
          data={questions}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ gap: 10, paddingBottom: 20 }}
          renderItem={({ item }) => (
            <MobileQuestionCard
              question={item}
              onPress={() => router.push(`/question/${item.id}`)}
            />
          )}
        />
      ) : (
        <FlatList
          data={profiles}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ gap: 10, paddingBottom: 20 }}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push(`/user/${item.username}`)}
              style={{
                backgroundColor: theme.bgSecondary,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 12,
                padding: 14,
                gap: 6,
              }}
            >
              <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 15 }}>
                {item.display_name} (@{item.username})
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <MobileRankBadge rank={item.rank_level} />
                <MobileTierBadge tier={item.contribution_tier} />
              </View>
              <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                {item.reputation_points} pts • {item.best_answers_count} best answers
              </Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
