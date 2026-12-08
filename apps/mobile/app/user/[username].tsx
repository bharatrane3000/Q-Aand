import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { fetchProfileByUsername } from '@globalqa/supabase';
import type { Profile } from '@globalqa/shared';
import { isMobileSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { useMobileAuth } from '../../src/context/MobileAuthContext';
import { MobileRankBadge, MobileTierBadge } from '../../src/components/RankBadge';

export default function MobileUserProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const router = useRouter();
  const { userId, theme } = useMobileAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [following, setFollowing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!username || !isMobileSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    void fetchProfileByUsername(supabase, username).then(async ({ profile: p }) => {
      setProfile(p);
      if (p && userId && userId !== p.id) {
        const { data } = await supabase
          .from('follows')
          .select('follower_id')
          .eq('follower_id', userId)
          .eq('following_id', p.id)
          .maybeSingle();
        setFollowing(Boolean(data));
      }
      setLoading(false);
    });
  }, [username, userId]);

  const toggleFollow = async () => {
    if (!userId || !profile) {
      router.push('/login');
      return;
    }
    if (following) {
      setFollowing(false);
      await supabase
        .from('follows')
        .delete()
        .eq('follower_id', userId)
        .eq('following_id', profile.id);
    } else {
      setFollowing(true);
      await supabase
        .from('follows')
        .insert({ follower_id: userId, following_id: profile.id });
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }
  if (!profile) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: theme.textMuted }}>User not found.</Text>
      </View>
    );
  }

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
        <Text style={{ color: theme.textMuted }}>
          @{profile.username} {profile.country ? `• ${profile.country}` : ''}
        </Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <MobileRankBadge rank={profile.rank_level} />
          <MobileTierBadge tier={profile.contribution_tier} />
        </View>
        {profile.bio ? <Text style={{ color: theme.textSecondary }}>{profile.bio}</Text> : null}
        <Text style={{ color: theme.emerald, fontWeight: '700' }}>
          {profile.reputation_points.toLocaleString()} pts • {profile.best_answers_count} Best Answers
        </Text>

        {userId !== profile.id && (
          <View style={{ flexDirection: 'row', gap: 10, paddingTop: 6 }}>
            <Pressable
              onPress={() => void toggleFollow()}
              style={{
                flex: 1,
                backgroundColor: following ? theme.bgElevated : theme.accent,
                borderRadius: 10,
                paddingVertical: 11,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>
                {following ? 'Following' : 'Follow'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push(`/messages?with=${profile.id}` as never)}
              style={{
                flex: 1,
                backgroundColor: theme.bgElevated,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 10,
                paddingVertical: 11,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>Message</Text>
            </Pressable>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
