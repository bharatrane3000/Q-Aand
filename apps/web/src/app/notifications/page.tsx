'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { formatRelativeTime, type NotificationItem } from '@globalqa/shared';
import { AppShell } from '@/components/ui/AppShell';
import { useApp } from '@/components/providers/AppProvider';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';

export default function NotificationsPage() {
  const { user } = useApp();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    if (!user || !isWebSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const supabase = createWebBrowserClient();
    const { data } = await supabase
      .from('notifications')
      .select('*, actor:profiles!notifications_actor_id_fkey(*)')
      .eq('recipient_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    setItems((data ?? []) as NotificationItem[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!user || !isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();
    const ch = supabase
      .channel(`notif-page-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${user.id}`,
        },
        () => void loadNotifications()
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [user, loadNotifications]);

  const markAllRead = async () => {
    if (!user) return;
    const supabase = createWebBrowserClient();
    await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('recipient_id', user.id)
      .eq('is_read', false);
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const markOneRead = async (id: string) => {
    const supabase = createWebBrowserClient();
    await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', id);
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
  };

  return (
    <AppShell>
      <div className="max-w-3xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Bell className="w-6 h-6 text-indigo-400" />
            <span>Notifications</span>
          </h1>
          {items.some((n) => !n.is_read) && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold"
            >
              <CheckCheck className="w-4 h-4 text-emerald-400" /> Mark all read
            </button>
          )}
        </div>

        {loading ? (
          <div className="card-surface p-10 flex items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading notifications...
          </div>
        ) : items.length === 0 ? (
          <div className="card-surface p-10 text-center text-sm text-[var(--text-muted)]">
            You have no notifications yet.
          </div>
        ) : (
          <div className="card-surface divide-y divide-[var(--border-subtle)]">
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-3 ${
                  !n.is_read ? 'bg-indigo-500/[0.06]' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.is_read && <span className="w-2 h-2 rounded-full bg-indigo-400" />}
                    <span className="text-sm font-semibold">{n.title}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded bg-white/5 text-[var(--text-muted)]">
                      {n.type.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{n.body}</p>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {formatRelativeTime(n.created_at)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {n.link && (
                    <Link
                      href={n.link}
                      onClick={() => void markOneRead(n.id)}
                      className="text-xs text-indigo-400 hover:underline font-medium"
                    >
                      Open →
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
