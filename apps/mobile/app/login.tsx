import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { loginSchema } from '@globalqa/shared';
import { isMobileSupabaseConfigured, supabase } from '../src/lib/supabase';
import { useMobileAuth } from '../src/context/MobileAuthContext';

WebBrowser.maybeCompleteAuthSession();

export default function MobileLoginScreen() {
  const router = useRouter();
  const { theme } = useMobileAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    setError('');
    if (!isMobileSupabaseConfigured()) {
      setError('Configure EXPO_PUBLIC_SUPABASE_URL and ANON_KEY in apps/mobile/.env');
      return;
    }

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid login inputs');
      return;
    }

    setLoading(true);
    try {
      const { error: err } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (err) {
        setError(err.message);
        return;
      }
      router.replace('/(tabs)');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!isMobileSupabaseConfigured()) {
      setError('Supabase credentials are not configured yet.');
      return;
    }
    const redirectTo = Linking.createURL('auth/callback');
    const { data, error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (oauthErr || !data?.url) {
      setError(oauthErr?.message ?? 'Could not initiate Google login');
      return;
    }
    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type === 'success' && res.url) {
      const urlObj = new URL(res.url);
      const accessToken = urlObj.searchParams.get('access_token');
      const refreshToken = urlObj.searchParams.get('refresh_token');
      if (accessToken && refreshToken) {
        await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        router.replace('/(tabs)');
      }
    }
  };

  return (
    <View style={{ flex: 1, padding: 20, justifyContent: 'center', gap: 16 }}>
      <Text style={{ color: theme.textPrimary, fontSize: 24, fontWeight: '800' }}>
        Sign In to GlobalQA
      </Text>

      <Pressable
        onPress={() => void handleGoogleLogin()}
        style={{
          backgroundColor: theme.bgElevated,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          paddingVertical: 13,
          alignItems: 'center',
        }}
      >
        <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>Continue with Google</Text>
      </Pressable>

      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="Email address"
        placeholderTextColor={theme.textMuted}
        style={{
          backgroundColor: theme.bgElevated,
          color: theme.textPrimary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 13,
        }}
      />

      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="Password"
        placeholderTextColor={theme.textMuted}
        style={{
          backgroundColor: theme.bgElevated,
          color: theme.textPrimary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 13,
        }}
      />

      {error ? <Text style={{ color: theme.rose, fontSize: 13 }}>{error}</Text> : null}

      <Pressable
        onPress={() => void handleLogin()}
        disabled={loading}
        style={{
          backgroundColor: theme.accent,
          borderRadius: 12,
          paddingVertical: 14,
          alignItems: 'center',
        }}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }}>Sign In</Text>
        )}
      </Pressable>

      <Link href="/register" style={{ color: theme.accent, textAlign: 'center', fontWeight: '600' }}>
        New here? Create free account
      </Link>
    </View>
  );
}
