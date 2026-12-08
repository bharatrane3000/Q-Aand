import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatRelativeTime, type NotificationItem } from '@globalqa/shared';
import { fetchNotifications } from '@globalqa/supabase';
import { isMobileSupabaseConfigured, supabase } from '../../src/lib/supabase';
import { useMobileAuth } from '../../src/context/MobileAuthContext';

export default function MobileNotificationsScreen() {
  const router = useRouter();
  const { userId, theme, refreshProfile } = useMobileAuth();
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = useCallback(async () => {
    if (!userId || !isMobileSupabaseConfigured()) return;
    const rows = await fetchNotifications(supabase, userId, 40);
    setItems(rows);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const markAllRead = async () => {
    if (!userId) return;
    await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('recipient_id', userId)
      .eq('is_read', false);
    await load();
    await refreshProfile();
  };

  if (!userId) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 }}>
        <Text style={{ color: theme.textPrimary, fontSize: 16, fontWeight: '700' }}>
          Sign in to receive live alerts
        </Text>
        <Pressable
          onPress={() => router.push('/login')}
          style={{ backgroundColor: theme.accent, paddingHorizontal: 20, paddingVertical: 11, borderRadius: 12 }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Sign In</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bgPrimary }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 10,
        }}
      >
        <Text style={{ color: theme.textMuted, fontSize: 12 }}>
          Push &amp; In-App Activity
        </Text>
        <Pressable onPress={() => void markAllRead()}>
          <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>
            Mark all read
          </Text>
        </Pressable>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 14, gap: 8 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              if (item.entity_type === 'question' && item.entity_id) {
                router.push(`/question/${item.entity_id}`);
              }
            }}
            style={{
              backgroundColor: item.is_read ? theme.bgSecondary : 'rgba(99,102,241,0.12)',
              borderColor: theme.border,
              borderWidth: 1,
              borderRadius: 12,
              padding: 13,
              gap: 4,
            }}
          >
            <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 14 }}>
              {item.title}
            </Text>
            <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{item.body}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 11 }}>
              {formatRelativeTime(item.created_at)}
            </Text>
          </Pressable>
        )}
        ListEmptyComponent={
          <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>
            No notifications yet.
          </Text>
        }
      />
    </View>
  );
}
