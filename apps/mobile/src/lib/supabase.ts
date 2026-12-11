import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import {
  createHttpLocalTransport,
  createLocalBackendClient,
  isLocalBackendMode,
  isSupabaseConfigured,
} from '@globalqa/supabase';

const backendMode = process.env.EXPO_PUBLIC_BACKEND_MODE ?? 'local';
const webApiUrl = process.env.EXPO_PUBLIC_WEB_API_URL ?? 'http://localhost:3000';
const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://placeholder.supabase.co';
const supabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? 'placeholder-anon-key';

export const isMobileSupabaseConfigured = () =>
  isLocalBackendMode(backendMode)
    ? Boolean(webApiUrl && webApiUrl.startsWith('http'))
    : isSupabaseConfigured(supabaseUrl, supabaseAnonKey);

export const supabase = isLocalBackendMode(backendMode)
  ? createLocalBackendClient(createHttpLocalTransport(webApiUrl, AsyncStorage))
  : createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function registerForAndroidPushNotifications(userId: string): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'GlobalQA Notifications',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#6366f1',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return null;

    const projectId =
      process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
      Constants?.expoConfig?.extra?.eas?.projectId;

    const tokenData = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenData.data;

    if (token && isMobileSupabaseConfigured()) {
      await supabase.from('user_push_tokens').upsert(
        {
          user_id: userId,
          expo_push_token: token,
          platform: Platform.OS,
          device_name: Device.modelName ?? 'Android Device',
          is_active: true,
        },
        { onConflict: 'expo_push_token' }
      );
    }
    return token;
  } catch {
    return null;
  }
}
