'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  translate,
  type DbUser,
  type Profile,
  type TranslationKey,
} from '@globalqa/shared';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';

type ThemeMode = 'dark' | 'light';

interface AppContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  language: string;
  setLanguage: (lang: string) => void;
  t: (key: TranslationKey) => string;
  user: DbUser | null;
  profile: Profile | null;
  unreadNotifications: number;
  unreadMessages: number;
  supabaseConfigured: boolean;
  refreshUser: () => Promise<void>;
  signOut: (global?: boolean) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({
  children,
  initialUser,
  initialProfile,
  supabaseConfigured,
}: {
  children: React.ReactNode;
  initialUser: DbUser | null;
  initialProfile: Profile | null;
  supabaseConfigured: boolean;
}) {
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [user, setUser] = useState<DbUser | null>(initialUser);
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [language, setLanguageState] = useState<string>(
    initialProfile?.preferred_language ?? 'en'
  );
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  // Sync theme with html class
  useEffect(() => {
    const saved = window.localStorage.getItem('globalqa-theme') as ThemeMode | null;
    const nextTheme = saved === 'light' ? 'light' : 'dark';
    setTheme(nextTheme);
    document.documentElement.classList.toggle('light', nextTheme === 'light');
    document.documentElement.classList.toggle('dark', nextTheme === 'dark');

    const savedLang = window.localStorage.getItem('globalqa-lang');
    if (savedLang && !initialProfile?.preferred_language) {
      setLanguageState(savedLang);
    }
  }, [initialProfile?.preferred_language]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      window.localStorage.setItem('globalqa-theme', next);
      document.documentElement.classList.toggle('light', next === 'light');
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  }, []);

  const setLanguage = useCallback((lang: string) => {
    setLanguageState(lang);
    window.localStorage.setItem('globalqa-lang', lang);
  }, []);

  const t = useCallback(
    (key: TranslationKey) => translate(language, key),
    [language]
  );

  const refreshCounts = useCallback(async (userId: string) => {
    if (!isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();
    const [{ count: notifCount }, { count: msgCount }] = await Promise.all([
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', userId)
        .eq('is_read', false),
      supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', userId)
        .eq('is_read', false),
    ]);
    setUnreadNotifications(notifCount ?? 0);
    setUnreadMessages(msgCount ?? 0);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();
    if (!authUser) {
      setUser(null);
      setProfile(null);
      setUnreadNotifications(0);
      setUnreadMessages(0);
      return;
    }

    const [{ data: u }, { data: p }] = await Promise.all([
      supabase.from('users').select('*').eq('id', authUser.id).maybeSingle(),
      supabase.from('profiles').select('*').eq('id', authUser.id).maybeSingle(),
    ]);
    setUser((u as DbUser | null) ?? null);
    setProfile((p as Profile | null) ?? null);
    if (p?.preferred_language) {
      setLanguageState(p.preferred_language);
    }
    await refreshCounts(authUser.id);
  }, [refreshCounts]);

  const signOut = useCallback(async (global = false) => {
    if (isWebSupabaseConfigured()) {
      const supabase = createWebBrowserClient();
      await supabase.auth.signOut({ scope: global ? 'global' : 'local' });
    }
    setUser(null);
    setProfile(null);
    setUnreadNotifications(0);
    setUnreadMessages(0);
    window.location.href = '/';
  }, []);

  useEffect(() => {
    if (!isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();

    if (user?.id) {
      void refreshCounts(user.id);
    }

    const { data: authSub } = supabase.auth.onAuthStateChange(() => {
      void refreshUser();
    });

    let notifChannel: ReturnType<typeof supabase.channel> | null = null;
    if (user?.id) {
      notifChannel = supabase
        .channel(`user-live-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `recipient_id=eq.${user.id}`,
          },
          () => {
            void refreshCounts(user.id);
          }
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'messages',
            filter: `recipient_id=eq.${user.id}`,
          },
          () => {
            void refreshCounts(user.id);
          }
        )
        .subscribe();
    }

    return () => {
      authSub.subscription.unsubscribe();
      if (notifChannel) {
        void supabase.removeChannel(notifChannel);
      }
    };
  }, [user?.id, refreshCounts, refreshUser]);

  const value = useMemo<AppContextValue>(
    () => ({
      theme,
      toggleTheme,
      language,
      setLanguage,
      t,
      user,
      profile,
      unreadNotifications,
      unreadMessages,
      supabaseConfigured,
      refreshUser,
      signOut,
    }),
    [
      theme,
      toggleTheme,
      language,
      setLanguage,
      t,
      user,
      profile,
      unreadNotifications,
      unreadMessages,
      supabaseConfigured,
      refreshUser,
      signOut,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
