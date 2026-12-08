'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { MessageCircle, Send } from 'lucide-react';
import { formatRelativeTime, type MessageItem, type Profile } from '@globalqa/shared';
import { AppShell } from '@/components/ui/AppShell';
import { Avatar } from '@/components/ui/Avatar';
import { useApp } from '@/components/providers/AppProvider';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';

export default function MessagesPage() {
  const { user } = useApp();
  const params = useSearchParams();
  const initialPeerId = params.get('with');

  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [peers, setPeers] = useState<Profile[]>([]);
  const [activePeerId, setActivePeerId] = useState<string | null>(initialPeerId);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const loadMessages = useCallback(async () => {
    if (!user || !isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();
    const { data } = await supabase
      .from('messages')
      .select(
        '*, sender:profiles!messages_sender_id_fkey(*), recipient:profiles!messages_recipient_id_fkey(*)'
      )
      .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`)
      .order('created_at', { ascending: true })
      .limit(200);

    const rows = (data ?? []) as MessageItem[];
    setMessages(rows);

    const peerMap = new Map<string, Profile>();
    for (const m of rows) {
      const other = m.sender_id === user.id ? m.recipient : m.sender;
      if (other) peerMap.set(other.id, other);
    }

    if (initialPeerId && !peerMap.has(initialPeerId)) {
      const { data: peerProf } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', initialPeerId)
        .maybeSingle();
      if (peerProf) peerMap.set(peerProf.id, peerProf as Profile);
    }

    const peerList = [...peerMap.values()];
    setPeers(peerList);
    if (!activePeerId && peerList[0]) {
      setActivePeerId(peerList[0].id);
    }
  }, [user, initialPeerId, activePeerId]);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (!user || !activePeerId || !isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();
    void supabase
      .from('messages')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('sender_id', activePeerId)
      .eq('recipient_id', user.id)
      .eq('is_read', false);
  }, [user, activePeerId]);

  useEffect(() => {
    if (!user || !isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();
    const ch = supabase
      .channel(`dm-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        () => void loadMessages()
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [user, loadMessages]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user || !activePeerId || !draft.trim()) return;
    const supabase = createWebBrowserClient();
    const { error: sendErr } = await supabase.from('messages').insert({
      sender_id: user.id,
      recipient_id: activePeerId,
      body: draft.trim(),
    });
    if (sendErr) {
      setError(sendErr.message);
      return;
    }
    setDraft('');
    await loadMessages();
  };

  const activeThread = messages.filter(
    (m) =>
      (m.sender_id === user?.id && m.recipient_id === activePeerId) ||
      (m.recipient_id === user?.id && m.sender_id === activePeerId)
  );
  const activePeer = peers.find((p) => p.id === activePeerId);

  return (
    <AppShell>
      <div className="space-y-4">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <MessageCircle className="w-6 h-6 text-indigo-400" />
          <span>Private Messages</span>
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-h-[520px]">
          {/* Conversations */}
          <div className="card-surface p-3 space-y-2">
            <div className="text-xs font-semibold text-[var(--text-muted)] px-2 py-1">
              Conversations
            </div>
            {peers.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] p-3">
                Visit any contributor profile and click Message to start a conversation.
              </p>
            ) : (
              peers.map((peer) => (
                <button
                  key={peer.id}
                  type="button"
                  onClick={() => setActivePeerId(peer.id)}
                  className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl text-left transition ${
                    activePeerId === peer.id
                      ? 'bg-indigo-600/20 border border-indigo-500/40'
                      : 'hover:bg-white/5'
                  }`}
                >
                  <Avatar src={peer.avatar_url} name={peer.display_name} size={34} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{peer.display_name}</div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      @{peer.username}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Chat Thread */}
          <div className="md:col-span-2 card-surface flex flex-col justify-between p-4">
            {activePeer ? (
              <>
                <div className="pb-3 border-b border-[var(--border-subtle)] flex items-center gap-2.5">
                  <Avatar src={activePeer.avatar_url} name={activePeer.display_name} size={32} />
                  <div>
                    <div className="font-semibold text-sm">{activePeer.display_name}</div>
                    <div className="text-xs text-[var(--text-muted)]">@{activePeer.username}</div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto py-4 space-y-3 max-h-[380px]">
                  {activeThread.map((m) => {
                    const isMine = m.sender_id === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${
                            isMine
                              ? 'bg-indigo-600 text-white'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                          }`}
                        >
                          {m.body}
                        </div>
                        <span className="text-[10px] text-[var(--text-muted)] mt-1">
                          {formatRelativeTime(m.created_at)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={sendMessage} className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                  {error && <p className="text-xs text-rose-400">{error}</p>}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Write a message..."
                      className="input-surface flex-1 px-3.5 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-1.5"
                    >
                      <Send className="w-4 h-4" /> Send
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-[var(--text-muted)]">
                Select a conversation to view messages.
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
