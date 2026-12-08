import React from 'react';
import { AppShell } from '@/components/ui/AppShell';

export default function TermsPage() {
  return (
    <AppShell>
      <div className="max-w-3xl card-surface p-6 sm:p-8 space-y-4 text-sm text-[var(--text-secondary)]">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Terms &amp; Conditions</h1>
        <p>
          By participating on GlobalQA, you agree to contribute honestly, respect copyright and intellectual property, and avoid spam, automated scraping, self-voting, or vote manipulation.
        </p>
        <p>
          Administrators and moderators reserve the right to remove abusive content, apply reputation penalties for verified abuse, or suspend accounts violating community safety.
        </p>
      </div>
    </AppShell>
  );
}
