import React from 'react';
import { HelpCircle, ShieldCheck, Trophy } from 'lucide-react';
import { AppShell } from '@/components/ui/AppShell';

export default function HelpCenterPage() {
  return (
    <AppShell>
      <div className="max-w-3xl space-y-6">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <HelpCircle className="w-6 h-6 text-indigo-400" />
          <span>Help Center</span>
        </h1>
        <div className="card-surface p-6 space-y-5 text-sm text-[var(--text-secondary)]">
          <section className="space-y-1.5">
            <h2 className="font-bold text-base text-[var(--text-primary)]">
              How do I ask a great question?
            </h2>
            <p>
              Choose the closest category, check the live Similar Questions suggestions, write a clear title, and provide full context, code snippets, or screenshots so contributors can give accurate solutions.
            </p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-bold text-base text-[var(--text-primary)] flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-400" /> How Reputation &amp; Ranks Work
            </h2>
            <p>
              Every answer submitted grants +2 points, each upvote grants +10, Best Answer selection grants +50, helpful comments earn +3, and Verified Helpful contributions earn +15. Ranks progress automatically from Bronze Helper (0–499) through Silver (500), Gold (1,500), Diamond (5,000), and Legend Helper (10,000+).
            </p>
          </section>
          <section className="space-y-1.5">
            <h2 className="font-bold text-base text-[var(--text-primary)] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> How Expert Verification Works
            </h2>
            <p>
              Go to Settings → Expert Verification to submit your professional or academic credentials. Moderators verify every application manually before granting the Verified Expert badge.
            </p>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
