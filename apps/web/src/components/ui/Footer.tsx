import React from 'react';
import Link from 'next/link';
import { BRAND_NAME, BRAND_TAGLINE } from '@globalqa/shared';

export function Footer() {
  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] mt-16 pb-20 lg:pb-8">
      <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
        <div className="space-y-2">
          <div className="font-bold text-base text-[var(--text-primary)]">{BRAND_NAME}</div>
          <p className="text-xs text-[var(--text-muted)]">{BRAND_TAGLINE}</p>
        </div>
        <div className="space-y-2">
          <div className="font-semibold text-[var(--text-primary)]">Community</div>
          <ul className="space-y-1.5 text-[var(--text-muted)]">
            <li><Link href="/feed" className="hover:text-[var(--text-primary)]">Home Feed</Link></li>
            <li><Link href="/explore" className="hover:text-[var(--text-primary)]">Explore Discussions</Link></li>
            <li><Link href="/categories" className="hover:text-[var(--text-primary)]">Categories</Link></li>
            <li><Link href="/experts" className="hover:text-[var(--text-primary)]">Expert Directory</Link></li>
            <li><Link href="/leaderboard" className="hover:text-[var(--text-primary)]">Leaderboard</Link></li>
          </ul>
        </div>
        <div className="space-y-2">
          <div className="font-semibold text-[var(--text-primary)]">Resources</div>
          <ul className="space-y-1.5 text-[var(--text-muted)]">
            <li><Link href="/ask" className="hover:text-[var(--text-primary)]">Ask a Question</Link></li>
            <li><Link href="/help" className="hover:text-[var(--text-primary)]">Help Center</Link></li>
            <li><Link href="/guidelines" className="hover:text-[var(--text-primary)]">Community Guidelines</Link></li>
          </ul>
        </div>
        <div className="space-y-2">
          <div className="font-semibold text-[var(--text-primary)]">Legal & Trust</div>
          <ul className="space-y-1.5 text-[var(--text-muted)]">
            <li><Link href="/privacy" className="hover:text-[var(--text-primary)]">Privacy Policy</Link></li>
            <li><Link href="/terms" className="hover:text-[var(--text-primary)]">Terms & Conditions</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
