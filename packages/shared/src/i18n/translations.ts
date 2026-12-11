export type TranslationKey =
  | 'app.tagline'
  | 'nav.home'
  | 'nav.explore'
  | 'nav.ask'
  | 'nav.categories'
  | 'nav.experts'
  | 'nav.leaderboard'
  | 'nav.store'
  | 'nav.notifications'
  | 'nav.messages'
  | 'nav.saved'
  | 'nav.profile'
  | 'nav.settings'
  | 'nav.admin'
  | 'auth.login'
  | 'auth.register'
  | 'auth.logout'
  | 'question.askCta'
  | 'question.solved'
  | 'question.open'
  | 'question.closed'
  | 'question.answers'
  | 'question.submitAnswer'
  | 'question.bestAnswer'
  | 'profile.reputation'
  | 'profile.rank'
  | 'common.searchPlaceholder'
  | 'common.loading'
  | 'common.emptyState'
  | 'common.translateAssist';

export const TRANSLATIONS: Record<'en' | 'hi' | 'mr', Record<TranslationKey, string>> = {
  en: {
    'app.tagline': 'One World. Unlimited Questions. Unlimited Answers.',
    'nav.home': 'Home Feed',
    'nav.explore': 'Explore',
    'nav.ask': 'Ask Question',
    'nav.categories': 'Categories',
    'nav.experts': 'Experts',
    'nav.leaderboard': 'Leaderboard',
    'nav.store': 'Reward Store',
    'nav.notifications': 'Notifications',
    'nav.messages': 'Messages',
    'nav.saved': 'Saved',
    'nav.profile': 'Profile',
    'nav.settings': 'Settings',
    'nav.admin': 'Admin',
    'auth.login': 'Sign In',
    'auth.register': 'Join Community',
    'auth.logout': 'Sign Out',
    'question.askCta': 'Ask a Question',
    'question.solved': 'Solved',
    'question.open': 'Open',
    'question.closed': 'Closed',
    'question.answers': 'Answers',
    'question.submitAnswer': 'Submit Answer (+2 pts)',
    'question.bestAnswer': 'Best Answer',
    'profile.reputation': 'Reputation',
    'profile.rank': 'Rank',
    'common.searchPlaceholder': 'Search questions, answers, users, or experts...',
    'common.loading': 'Loading...',
    'common.emptyState': 'No results found yet.',
    'common.translateAssist': 'Translation Assistance',
  },
  hi: {
    'app.tagline': 'एक विश्व। असीमित प्रश्न। असीमित उत्तर।',
    'nav.home': 'होम फ़ीड',
    'nav.explore': 'एक्सप्लोर',
    'nav.ask': 'प्रश्न पूछें',
    'nav.categories': 'श्रेणियाँ',
    'nav.experts': 'विशेषज्ञ',
    'nav.leaderboard': 'लीडरबोर्ड',
    'nav.store': 'रिवॉर्ड स्टोर',
    'nav.notifications': 'सूचनाएँ',
    'nav.messages': 'संदेश',
    'nav.saved': 'सहेजे गए',
    'nav.profile': 'प्रोफ़ाइल',
    'nav.settings': 'सेटिंग्स',
    'nav.admin': 'एडमिन',
    'auth.login': 'साइन इन करें',
    'auth.register': 'समुदाय से जुड़ें',
    'auth.logout': 'साइन आउट',
    'question.askCta': 'प्रश्न पूछें',
    'question.solved': 'हल हो गया',
    'question.open': 'खुला',
    'question.closed': 'बंद',
    'question.answers': 'उत्तर',
    'question.submitAnswer': 'उत्तर सबमिट करें (+2 अंक)',
    'question.bestAnswer': 'सर्वश्रेष्ठ उत्तर',
    'profile.reputation': 'प्रतिष्ठा',
    'profile.rank': 'रैंक',
    'common.searchPlaceholder': 'प्रश्न, उत्तर, उपयोगकर्ता या विशेषज्ञ खोजें...',
    'common.loading': 'लोड हो रहा है...',
    'common.emptyState': 'अभी तक कोई परिणाम नहीं मिला।',
    'common.translateAssist': 'अनुवाद सहायता',
  },
  mr: {
    'app.tagline': 'एक जग. अमर्यादित प्रश्न. अमर्यादित उत्तरे.',
    'nav.home': 'होम फीड',
    'nav.explore': 'एक्सप्लोर',
    'nav.ask': 'प्रश्न विचारा',
    'nav.categories': 'श्रेण्या',
    'nav.experts': 'तज्ज्ञ',
    'nav.leaderboard': 'लीडरबोर्ड',
    'nav.store': 'रिवॉर्ड स्टोअर',
    'nav.notifications': 'सूचना',
    'nav.messages': 'संदेश',
    'nav.saved': 'जतन केलेले',
    'nav.profile': 'प्रोफाइल',
    'nav.settings': 'सेटिंग्ज',
    'nav.admin': 'प्रशासन',
    'auth.login': 'साइन इन करा',
    'auth.register': 'समुदायात सामील व्हा',
    'auth.logout': 'साइन आउट',
    'question.askCta': 'प्रश्न विचारा',
    'question.solved': 'सुटलेला',
    'question.open': 'खुला',
    'question.closed': 'बंद',
    'question.answers': 'उत्तरे',
    'question.submitAnswer': 'उत्तर सबमिट करा (+2 गुण)',
    'question.bestAnswer': 'सर्वोत्तम उत्तर',
    'profile.reputation': 'प्रतिष्ठा',
    'profile.rank': 'रँक',
    'common.searchPlaceholder': 'प्रश्न, उत्तरे, वापरकर्ते किंवा तज्ज्ञ शोधा...',
    'common.loading': 'लोड होत आहे...',
    'common.emptyState': 'अद्याप कोणतेही निकाल सापडले नाहीत.',
    'common.translateAssist': 'भाषांतर सहाय्य',
  },
};

export function translate(lang: string | undefined, key: TranslationKey): string {
  const code = lang === 'hi' || lang === 'mr' ? lang : 'en';
  return TRANSLATIONS[code][key] ?? TRANSLATIONS.en[key];
}
