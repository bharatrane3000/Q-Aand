import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { BRAND_DESCRIPTION, BRAND_NAME, BRAND_TAGLINE } from '@globalqa/shared';
import { getServerUserContext } from '@/lib/supabase/server';
import { AppProvider } from '@/components/providers/AppProvider';
import { Navbar } from '@/components/ui/Navbar';
import { MobileBottomNav } from '@/components/ui/Sidebar';
import { Footer } from '@/components/ui/Footer';
import { SetupBanner } from '@/components/ui/SetupBanner';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: {
    default: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
    template: `%s | ${BRAND_NAME}`,
  },
  description: BRAND_DESCRIPTION,
};

export const dynamic = 'force-dynamic';

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user, profile, configured } = await getServerUserContext();

  return (
    <html lang="en" className={`dark ${inter.variable} ${mono.variable}`}>
      <body className="min-h-screen flex flex-col font-sans antialiased">
        <AppProvider
          initialUser={user}
          initialProfile={profile}
          supabaseConfigured={configured}
        >
          {!configured && <SetupBanner />}
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
          <MobileBottomNav />
        </AppProvider>
      </body>
    </html>
  );
}
