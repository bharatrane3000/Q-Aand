'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Award,
  BadgeCheck,
  Bell,
  Bookmark,
  Coins,
  Compass,
  HelpCircle,
  Home,
  LayoutGrid,
  MessageCircle,
  PlusCircle,
  Settings,
  ShieldAlert,
  ShoppingBag,
  User,
} from 'lucide-react';
import { useApp } from '@/components/providers/AppProvider';

export function Sidebar() {
  const pathname = usePathname();
  const { user, profile, t } = useApp();

  const navItems = [
    { href: '/feed', label: t('nav.home'), icon: Home },
    { href: '/explore', label: t('nav.explore'), icon: Compass },
    { href: '/categories', label: t('nav.categories'), icon: LayoutGrid },
    { href: '/experts', label: t('nav.experts'), icon: BadgeCheck },
    { href: '/leaderboard', label: t('nav.leaderboard'), icon: Award },
    { href: '/store', label: t('nav.store'), icon: ShoppingBag },
    { href: '/saved', label: t('nav.saved'), icon: Bookmark },
    { href: '/messages', label: t('nav.messages'), icon: MessageCircle },
    { href: '/notifications', label: t('nav.notifications'), icon: Bell },
    { href: '/settings', label: t('nav.settings'), icon: Settings },
    { href: '/help', label: 'Help Center', icon: HelpCircle },
  ];

  return (
    <aside className="hidden lg:flex flex-col w-60 shrink-0 gap-1 sticky top-20 self-start">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
              active
                ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/35'
                : 'text-[var(--text-secondary)] hover:bg-white/5 hover:text-[var(--text-primary)]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}

      {(user?.role === 'admin' || user?.role === 'moderator') && (
        <Link
          href="/admin"
          className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold mt-2 transition ${
            pathname.startsWith('/admin')
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              : 'text-amber-300/90 hover:bg-amber-500/10'
          }`}
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{t('nav.admin')}</span>
        </Link>
      )}

      {profile && (
        <div className="mt-4 card-surface p-3.5 space-y-2.5">
          <div className="text-xs text-[var(--text-muted)]">Your Progress</div>
          <div className="text-lg font-bold text-indigo-400">
            {profile.reputation_points.toLocaleString()} pts
          </div>
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            {profile.rank_level}
          </div>
          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-300">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              {(profile.coin_balance ?? 0).toLocaleString()} Coins
            </span>
            <Link href="/store" className="text-[11px] font-semibold text-amber-400 hover:underline">
              Spend →
            </Link>
          </div>
          <Link
            href={`/profile/${profile.username}`}
            className="text-xs text-indigo-400 hover:underline inline-block"
          >
            View reputation ledger →
          </Link>
        </div>
      )}
    </aside>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const { profile, unreadNotifications } = useApp();

  const items = [
    { href: '/feed', label: 'Home', icon: Home },
    { href: '/explore', label: 'Explore', icon: Compass },
    { href: '/ask', label: 'Ask', icon: PlusCircle },
    {
      href: '/notifications',
      label: 'Alerts',
      icon: Bell,
      badge: unreadNotifications,
    },
    {
      href: profile ? `/profile/${profile.username}` : '/login',
      label: 'Profile',
      icon: User,
    },
  ];

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]/95 backdrop-blur-md">
      <div className="grid grid-cols-5 h-16">
        {items.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] relative ${
                active ? 'text-indigo-400 font-semibold' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
              {item.badge && item.badge > 0 ? (
                <span className="absolute top-2 right-4 w-2 h-2 rounded-full bg-rose-500" />
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
