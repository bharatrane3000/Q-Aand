import React from 'react';
import { AppShell } from '@/components/ui/AppShell';

export default function CommunityGuidelinesPage() {
  return (
    <AppShell>
      <div className="max-w-3xl card-surface p-6 sm:p-8 space-y-4 text-sm text-[var(--text-secondary)]">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Community Guidelines</h1>
        <ul className="list-disc pl-5 space-y-2">
          <li>Be welcoming to learners from every country and language background.</li>
          <li>Never manipulate votes, create sockpuppet accounts, or farm reputation points.</li>
          <li>Always cite sources for medical, legal, or financial claims, and never misrepresent unverified opinions as professional advice.</li>
          <li>Clearly mark any AI-assisted drafts; never pass automated output off as human expert credentials.</li>
        </ul>
      </div>
    </AppShell>
  );
}
