import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { registerSchema } from '@globalqa/shared';
import { isMobileSupabaseConfigured, supabase } from '../src/lib/supabase';
import { useMobileAuth } from '../src/context/MobileAuthContext';

export default function MobileRegisterScreen() {
  const router = useRouter();
  const { theme } = useMobileAuth();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [country, setCountry] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleRegister = async () => {
    setError('');
    setInfo('');
    if (!isMobileSupabaseConfigured()) {
      setError('Configure EXPO_PUBLIC_SUPABASE_URL in apps/mobile/.env');
      return;
    }

    const parsed = registerSchema.safeParse({
      displayName,
      username,
      email,
      password,
      country,
      preferredLanguage: 'en',
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid input');
      return;
    }

    setLoading(true);
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            username: parsed.data.username.toLowerCase(),
            display_name: parsed.data.displayName,
            country: parsed.data.country,
            preferred_language: 'en',
          },
        },
      });
      if (err) {
        setError(err.message);
        return;
      }
      if (data.session) {
        router.replace('/(tabs)');
      } else {
        setInfo('Account created! Check your email to verify and sign in.');
      }
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    backgroundColor: theme.bgElevated,
    color: theme.textPrimary,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
  } as const;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
      <Text style={{ color: theme.textPrimary, fontSize: 22, fontWeight: '800' }}>
        Join GlobalQA Free
      </Text>
      <TextInput
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="Display Name"
        placeholderTextColor={theme.textMuted}
        style={inputStyle}
      />
      <TextInput
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        placeholder="Unique Username"
        placeholderTextColor={theme.textMuted}
        style={inputStyle}
      />
      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="Email"
        placeholderTextColor={theme.textMuted}
        style={inputStyle}
      />
      <TextInput
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="Password (8+ chars, upper, lower, number)"
        placeholderTextColor={theme.textMuted}
        style={inputStyle}
      />
      <TextInput
        value={country}
        onChangeText={setCountry}
        placeholder="Country (optional)"
        placeholderTextColor={theme.textMuted}
        style={inputStyle}
      />

      {error ? <Text style={{ color: theme.rose, fontSize: 13 }}>{error}</Text> : null}
      {info ? <Text style={{ color: theme.emerald, fontSize: 13 }}>{info}</Text> : null}

      <Pressable
        onPress={() => void handleRegister()}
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
          <Text style={{ color: '#fff', fontWeight: '700' }}>Create Account</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}
