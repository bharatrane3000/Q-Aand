import React from 'react';
import { AppShell } from '@/components/ui/AppShell';

export default function PrivacyPolicyPage() {
  return (
    <AppShell>
      <div className="max-w-3xl card-surface p-6 sm:p-8 space-y-4 text-sm text-[var(--text-secondary)]">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Privacy Policy</h1>
        <p>
          GlobalQA respects your privacy. Public questions, answers, usernames, and reputation history are visible to the global community, while private messages, email addresses, notification feeds, and credential proof uploads are protected by strict PostgreSQL Row Level Security.
        </p>
        <p>
          You may update your profile details or permanently delete your account at any time from Settings → Sessions &amp; Deletion.
        </p>
      </div>
    </AppShell>
  );
}
