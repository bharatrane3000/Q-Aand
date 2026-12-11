import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { MobileAuthProvider, useMobileAuth } from '../src/context/MobileAuthContext';

void SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { theme, loading } = useMobileAuth();

  useEffect(() => {
    if (!loading) {
      void SplashScreen.hideAsync();
    }
  }, [loading]);

  return (
    <>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: theme.bgSecondary },
          headerTintColor: theme.textPrimary,
          contentStyle: { backgroundColor: theme.bgPrimary },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ title: 'Sign In' }} />
        <Stack.Screen name="register" options={{ title: 'Join GlobalQA' }} />
        <Stack.Screen name="question/[id]" options={{ title: 'Question Details' }} />
        <Stack.Screen name="user/[username]" options={{ title: 'Contributor Profile' }} />
        <Stack.Screen name="leaderboard" options={{ title: 'Global Leaderboard' }} />
        <Stack.Screen name="store" options={{ title: 'Reward Store & Coins' }} />
        <Stack.Screen name="messages" options={{ title: 'Private Messages' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <MobileAuthProvider>
      <RootNavigator />
    </MobileAuthProvider>
  );
}
