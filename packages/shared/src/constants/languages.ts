export interface SupportedLanguage {
  code: string;
  name: string;
  nativeName: string;
  rtl?: boolean;
  uiReady: boolean;
}

export const SUPPORTED_LANGUAGES: readonly SupportedLanguage[] = [
  { code: 'en', name: 'English', nativeName: 'English', uiReady: true },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', uiReady: true },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', uiReady: true },
  // Expandable international language registry
  { code: 'es', name: 'Spanish', nativeName: 'Español', uiReady: false },
  { code: 'fr', name: 'French', nativeName: 'Français', uiReady: false },
  { code: 'de', name: 'German', nativeName: 'Deutsch', uiReady: false },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', uiReady: false },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', rtl: true, uiReady: false },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', uiReady: false },
] as const;

export type CoreLanguageCode = 'en' | 'hi' | 'mr';
