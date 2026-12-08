import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BRAND_NAME, BRAND_TAGLINE } from '@globalqa/shared';
import { useMobileAuth } from '../src/context/MobileAuthContext';

const SLIDES = [
  {
    title: BRAND_NAME,
    subtitle: BRAND_TAGLINE,
    body: 'Ask any question across 15+ knowledge categories and receive helpful answers from contributors around the globe.',
  },
  {
    title: 'Earn Reputation & Global Ranks',
    subtitle: 'Bronze Helper → Silver → Gold → Diamond → Legend',
    body: 'Earn +2 per answer, +10 per upvote, +50 when chosen as Best Answer, +3 for helpful comments, and +15 for Verified Helpful bonuses.',
  },
  {
    title: 'Trusted Expertise & Real-Time Alerts',
    subtitle: 'Instant Android Push Notifications',
    body: 'Follow top solvers, apply for Verified Expert status with credentials, message peers securely, and use English, Hindi, or Marathi.',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { theme } = useMobileAuth();
  const [step, setStep] = useState(0);

  const finishOnboarding = async () => {
    await AsyncStorage.setItem('globalqa-onboarded', 'true');
    router.replace('/(tabs)');
  };

  const slide = SLIDES[step]!;

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: theme.bgPrimary,
        padding: 28,
        justifyContent: 'space-between',
      }}
    >
      <View style={{ paddingTop: 48, alignItems: 'flex-end' }}>
        <Pressable onPress={() => void finishOnboarding()}>
          <Text style={{ color: theme.textMuted, fontWeight: '600' }}>Skip</Text>
        </Pressable>
      </View>

      <View style={{ gap: 14 }}>
        <Text style={{ color: theme.accent, fontSize: 13, fontWeight: '700', letterSpacing: 1 }}>
          STEP {step + 1} OF {SLIDES.length}
        </Text>
        <Text style={{ color: theme.textPrimary, fontSize: 30, fontWeight: '800', lineHeight: 36 }}>
          {slide.title}
        </Text>
        <Text style={{ color: theme.emerald, fontSize: 15, fontWeight: '700' }}>
          {slide.subtitle}
        </Text>
        <Text style={{ color: theme.textSecondary, fontSize: 15, lineHeight: 22 }}>
          {slide.body}
        </Text>
      </View>

      <View style={{ gap: 12, paddingBottom: 24 }}>
        <Pressable
          onPress={() => {
            if (step < SLIDES.length - 1) setStep((s) => s + 1);
            else void finishOnboarding();
          }}
          style={{
            backgroundColor: theme.accent,
            borderRadius: 14,
            paddingVertical: 15,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>
            {step < SLIDES.length - 1 ? 'Continue' : 'Enter GlobalQA'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
