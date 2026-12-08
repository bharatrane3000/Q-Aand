# Android APK & AAB Build Guide

`apps/mobile` is preconfigured with `eas.json` for both installable Android APKs (`preview`) and Google Play Store Android App Bundles (`production`).

## Option A: Cloud Build with Expo EAS (Free Tier — No Local Android Studio Required)
1. Install EAS CLI and log in:
   ```bash
   npm install -g eas-cli
   eas login
   ```
2. Configure your project from `apps/mobile`:
   ```bash
   cd apps/mobile
   eas build:configure
   ```
3. Set your environment secrets (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_WEB_API_URL`) in Expo EAS secrets or `eas.json`.
4. **Build Installable APK** (for direct Android installation & QA testing):
   ```bash
   eas build -p android --profile preview
   ```
5. **Build Production Android App Bundle (`.aab`)** (for Google Play Console submission):
   ```bash
   eas build -p android --profile production
   ```

## Option B: Local Android Build (Requires Android SDK & JDK)
```bash
cd apps/mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease   # Outputs app-release.apk
./gradlew bundleRelease     # Outputs app-release.aab
```

## Android Push Notifications
- Ensure `EXPO_PUBLIC_EAS_PROJECT_ID` is set in `apps/mobile/.env`.
- On Android 13+, the app prompts for `POST_NOTIFICATIONS` permission on login and stores the Expo Push Token in `public.user_push_tokens`.
- For production FCM delivery on Android standalone builds, upload your Firebase `google-services.json` and FCM Server Key / Service Account JSON in Expo Project Credentials.
