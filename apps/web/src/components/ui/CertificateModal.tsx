'use client';

import React from 'react';
import { Award, CheckCircle2, Printer, ShieldCheck, X } from 'lucide-react';
import type { Profile, StoreRedemption } from '@globalqa/shared';

export function CertificateModal({
  redemption,
  profile,
  onClose,
}: {
  redemption: StoreRedemption;
  profile: Profile;
  onClose: () => void;
}) {
  const issuedDate = new Date(redemption.created_at).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 print:bg-white print:p-0">
      <div className="w-full max-w-2xl rounded-2xl border-2 border-amber-400/60 bg-gradient-to-br from-[#0e1526] via-[#111827] to-[#080c16] p-6 sm:p-8 shadow-2xl space-y-6 relative print:border-amber-600 print:text-black print:bg-white">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg hover:bg-white/10 text-[var(--text-muted)] print:hidden"
          aria-label="Close certificate"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="border border-amber-400/35 rounded-xl p-6 space-y-5 text-center relative">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-bold uppercase tracking-widest">
            <Award className="w-4 h-4" /> Official Contribution Certificate
          </div>

          <div className="space-y-1">
            <div className="text-xs uppercase tracking-[0.22em] text-[var(--text-muted)]">
              GlobalQA Knowledge Community
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
              {profile.display_name}
            </h2>
            <div className="text-sm text-indigo-300">
              @{profile.username} {profile.country ? `• ${profile.country}` : ''}
            </div>
          </div>

          <p className="text-sm text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
            Recognized for verified, helpful knowledge contributions on GlobalQA, achieving{' '}
            <strong className="text-amber-300">{profile.rank_level}</strong> status with{' '}
            <strong className="text-white">
              {profile.reputation_points.toLocaleString()} lifetime reputation points
            </strong>{' '}
            and{' '}
            <strong className="text-emerald-300">
              {profile.best_answers_count} Best Answers
            </strong>
            .
          </p>

          <div className="grid grid-cols-3 gap-3 pt-2 text-xs">
            <div className="rounded-lg bg-white/5 border border-white/10 p-3">
              <div className="text-[var(--text-muted)]">Serial Verification</div>
              <div className="font-mono font-bold text-amber-300 mt-0.5">
                {redemption.reward_code ?? 'VERIFIED'}
              </div>
            </div>
            <div className="rounded-lg bg-white/5 border border-white/10 p-3">
              <div className="text-[var(--text-muted)]">Issued On</div>
              <div className="font-semibold text-white mt-0.5">{issuedDate}</div>
            </div>
            <div className="rounded-lg bg-white/5 border border-white/10 p-3">
              <div className="text-[var(--text-muted)]">Authority</div>
              <div className="font-semibold text-emerald-300 mt-0.5 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> GlobalQA
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-300 pt-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Authenticated against immutable reputation &amp; coin redemption records</span>
          </div>
        </div>

        <div className="flex justify-end gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition"
          >
            <Printer className="w-4 h-4" /> Print / Save as PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
