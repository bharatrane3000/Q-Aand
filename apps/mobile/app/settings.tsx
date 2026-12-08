import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SUPPORTED_LANGUAGES } from '@globalqa/shared';
import { supabase } from '../src/lib/supabase';
import { useMobileAuth } from '../src/context/MobileAuthContext';

export default function MobileSettingsScreen() {
  const { userId, profile, theme, toggleTheme, language, setLanguage, refreshProfile } =
    useMobileAuth();
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [country, setCountry] = useState(profile?.country ?? '');

  const save = async () => {
    if (!userId) return;
    const { error } = await supabase
      .from('profiles')
      .update({
        display_name: displayName,
        bio,
        country,
        preferred_language: language,
      })
      .eq('id', userId);
    if (error) Alert.alert('Error', error.message);
    else {
      await refreshProfile();
      Alert.alert('Saved', 'Profile & preferences updated.');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bgPrimary }}
      contentContainerStyle={{ padding: 16, gap: 14 }}
    >
      <Pressable
        onPress={toggleTheme}
        style={{
          backgroundColor: theme.bgSecondary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 14,
        }}
      >
        <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
          Theme: {theme.mode === 'dark' ? '🌙 Dark Mode (Tap to switch)' : '☀️ Light Mode (Tap to switch)'}
        </Text>
      </Pressable>

      <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Preferred Language</Text>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {SUPPORTED_LANGUAGES.filter((l) => l.uiReady).map((lang) => (
          <Pressable
            key={lang.code}
            onPress={() => setLanguage(lang.code)}
            style={{
              backgroundColor: language === lang.code ? theme.accent : theme.bgSecondary,
              borderRadius: 999,
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}
          >
            <Text style={{ color: language === lang.code ? '#fff' : theme.textPrimary, fontWeight: '700' }}>
              {lang.name} ({lang.nativeName})
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="Display Name"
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
      <TextInput
        value={country}
        onChangeText={setCountry}
        placeholder="Country"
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
      <TextInput
        value={bio}
        onChangeText={setBio}
        multiline
        numberOfLines={4}
        placeholder="Biography"
        placeholderTextColor={theme.textMuted}
        style={{
          backgroundColor: theme.bgSecondary,
          color: theme.textPrimary,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 12,
          minHeight: 90,
        }}
      />

      <Pressable
        onPress={() => void save()}
        style={{ backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center' }}
      >
        <Text style={{ color: '#fff', fontWeight: '700' }}>Save Preferences</Text>
      </Pressable>
    </ScrollView>
  );
}
