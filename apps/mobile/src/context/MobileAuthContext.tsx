import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { translate, type Profile, type TranslationKey } from '@globalqa/shared';
import {
  isMobileSupabaseConfigured,
  registerForAndroidPushNotifications,
  supabase,
} from '../lib/supabase';

export interface ThemePalette {
  mode: 'dark' | 'light';
  bgPrimary: string;
  bgSecondary: string;
  bgElevated: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  accent: string;
  emerald: string;
  amber: string;
  rose: string;
}

const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bgPrimary: '#090d16',
  bgSecondary: '#111827',
  bgElevated: '#172033',
  textPrimary: '#f8fafc',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  border: 'rgba(148,163,184,0.2)',
  accent: '#6366f1',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
};

const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  bgPrimary: '#f8fafc',
  bgSecondary: '#ffffff',
  bgElevated: '#f1f5f9',
  textPrimary: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  border: 'rgba(15,23,42,0.12)',
  accent: '#4f46e5',
  emerald: '#059669',
  amber: '#d97706',
  rose: '#e11d48',
};

interface MobileContextValue {
  userId: string | null;
  email: string | null;
  profile: Profile | null;
  loading: boolean;
  unreadNotifications: number;
  language: string;
  setLanguage: (lang: string) => void;
  t: (key: TranslationKey) => string;
  theme: ThemePalette;
  toggleTheme: () => void;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const MobileAuthContext = createContext<MobileContextValue | null>(null);

export function MobileAuthProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [language, setLanguageState] = useState('en');
  const [themeMode, setThemeMode] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    AsyncStorage.getItem('globalqa-theme').then((saved) => {
      if (saved === 'light') setThemeMode('light');
    });
    AsyncStorage.getItem('globalqa-lang').then((saved) => {
      if (saved) setLanguageState(saved);
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      void AsyncStorage.setItem('globalqa-theme', next);
      return next;
    });
  }, []);

  const setLanguage = useCallback((lang: string) => {
    setLanguageState(lang);
    void AsyncStorage.setItem('globalqa-lang', lang);
  }, []);

  const t = useCallback((key: TranslationKey) => translate(language, key), [language]);

  const refreshProfile = useCallback(async () => {
    if (!isMobileSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setUserId(null);
      setEmail(null);
      setProfile(null);
      setUnreadNotifications(0);
      setLoading(false);
      return;
    }

    setUserId(user.id);
    setEmail(user.email ?? null);

    const [{ data: prof }, { count }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('recipient_id', user.id)
        .eq('is_read', false),
    ]);

    const typedProfile = (prof as Profile | null) ?? null;
    setProfile(typedProfile);
    if (typedProfile?.preferred_language) {
      setLanguageState(typedProfile.preferred_language);
    }
    setUnreadNotifications(count ?? 0);
    setLoading(false);

    void registerForAndroidPushNotifications(user.id);
  }, []);

  useEffect(() => {
    void refreshProfile();
    if (!isMobileSupabaseConfigured()) return;

    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      void refreshProfile();
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, [refreshProfile]);

  useEffect(() => {
    if (!userId || !isMobileSupabaseConfigured()) return;
    const ch = supabase
      .channel(`mobile-notifs-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${userId}`,
        },
        () => void refreshProfile()
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [userId, refreshProfile]);

  const signOut = useCallback(async () => {
    if (isMobileSupabaseConfigured()) {
      await supabase.auth.signOut();
    }
    setUserId(null);
    setEmail(null);
    setProfile(null);
    setUnreadNotifications(0);
  }, []);

  return (
    <MobileAuthContext.Provider
      value={{
        userId,
        email,
        profile,
        loading,
        unreadNotifications,
        language,
        setLanguage,
        t,
        theme: themeMode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE,
        toggleTheme,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </MobileAuthContext.Provider>
  );
}

export function useMobileAuth() {
  const ctx = useContext(MobileAuthContext);
  if (!ctx) throw new Error('useMobileAuth must be used inside MobileAuthProvider');
  return ctx;
}
