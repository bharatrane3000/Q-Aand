import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { formatRelativeTime, type MessageItem } from '@globalqa/shared';
import { isMobileSupabaseConfigured, supabase } from '../src/lib/supabase';
import { useMobileAuth } from '../src/context/MobileAuthContext';

export default function MobileMessagesScreen() {
  const { with: peerParam } = useLocalSearchParams<{ with?: string }>();
  const { userId, theme } = useMobileAuth();
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [peerId, setPeerId] = useState<string | null>(peerParam ?? null);
  const [draft, setDraft] = useState('');

  const load = useCallback(async () => {
    if (!userId || !isMobileSupabaseConfigured()) return;
    const { data } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
      .order('created_at', { ascending: true })
      .limit(100);
    const list = (data ?? []) as MessageItem[];
    setMessages(list);
    if (!peerId && list[0]) {
      setPeerId(list[0].sender_id === userId ? list[0].recipient_id : list[0].sender_id);
    }
  }, [userId, peerId]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    if (!userId || !peerId || !draft.trim()) return;
    const { error } = await supabase.from('messages').insert({
      sender_id: userId,
      recipient_id: peerId,
      body: draft.trim(),
    });
    if (error) Alert.alert('Message Error', error.message);
    else {
      setDraft('');
      await load();
    }
  };

  const thread = messages.filter(
    (m) =>
      (m.sender_id === userId && m.recipient_id === peerId) ||
      (m.recipient_id === userId && m.sender_id === peerId)
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bgPrimary, padding: 14, gap: 10 }}>
      {!peerId ? (
        <Text style={{ color: theme.textMuted, textAlign: 'center', marginTop: 40 }}>
          Open any contributor profile and tap Message to start a chat.
        </Text>
      ) : (
        <>
          <FlatList
            data={thread}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ gap: 8 }}
            renderItem={({ item }) => {
              const mine = item.sender_id === userId;
              return (
                <View style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
                  <View
                    style={{
                      backgroundColor: mine ? theme.accent : theme.bgSecondary,
                      borderRadius: 14,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      maxWidth: '80%',
                    }}
                  >
                    <Text style={{ color: mine ? '#fff' : theme.textPrimary }}>{item.body}</Text>
                    <Text style={{ color: mine ? '#e2e8f0' : theme.textMuted, fontSize: 10, marginTop: 2 }}>
                      {formatRelativeTime(item.created_at)}
                    </Text>
                  </View>
                </View>
              );
            }}
          />

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Write a message..."
              placeholderTextColor={theme.textMuted}
              style={{
                flex: 1,
                backgroundColor: theme.bgSecondary,
                color: theme.textPrimary,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}
            />
            <Pressable
              onPress={() => void send()}
              style={{ backgroundColor: theme.accent, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' }}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>Send</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
