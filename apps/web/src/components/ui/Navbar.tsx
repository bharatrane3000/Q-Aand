'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  ChevronDown,
  Coins,
  Compass,
  Globe,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  PlusCircle,
  Search,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { BRAND_NAME, SUPPORTED_LANGUAGES } from '@globalqa/shared';
import { useApp } from '@/components/providers/AppProvider';
import { Avatar } from './Avatar';
import { RankBadge } from './RankBadge';

export function Navbar() {
  const {
    theme,
    toggleTheme,
    language,
    setLanguage,
    t,
    user,
    profile,
    unreadNotifications,
    unreadMessages,
    signOut,
  } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      router.push('/explore');
      return;
    }
    router.push(`/explore?q=${encodeURIComponent(q)}`);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg hover:bg-white/10 text-[var(--text-secondary)]"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <Link href={user ? '/feed' : '/'} className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Globe className="w-5 h-5 text-white" />
            </div>
            <div className="hidden sm:block">
              <span className="font-bold text-lg tracking-tight text-[var(--text-primary)]">
                {BRAND_NAME}
              </span>
            </div>
          </Link>
        </div>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="flex-1 min-w-[180px] max-w-xl hidden lg:flex items-center relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('common.searchPlaceholder')}
            className="input-surface w-full pl-10 pr-4 py-2 text-sm"
          />
        </form>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/ask"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition shadow-sm whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span className="hidden sm:inline">{t('question.askCta')}</span>
          </Link>

          {/* Language Picker */}
          <div className="relative hidden sm:flex items-center shrink-0">
            <select
              aria-label="Preferred Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="input-surface appearance-none text-xs pl-3 pr-8 py-2 cursor-pointer whitespace-nowrap"
            >
              {SUPPORTED_LANGUAGES.filter((l) => l.uiReady).map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.nativeName}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-2.5 pointer-events-none" />
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user && profile ? (
            <>
              <Link
                href="/store"
                title="Helper Coins Reward Store"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-amber-400/35 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs font-bold transition whitespace-nowrap"
              >
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>{(profile.coin_balance ?? 0).toLocaleString()}</span>
              </Link>

              <Link
                href="/messages"
                aria-label="Messages"
                className="relative p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              >
                <MessageCircle className="w-4 h-4" />
                {unreadMessages > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-cyan-500 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadMessages > 99 ? '99+' : unreadMessages}
                  </span>
                )}
              </Link>

              <Link
                href="/notifications"
                aria-label="Notifications"
                className="relative p-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                  </span>
                )}
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-indigo-500/40 transition"
                >
                  <Avatar src={profile.avatar_url} name={profile.display_name} size={28} />
                  <span className="hidden lg:block text-xs font-semibold max-w-[100px] truncate">
                    {profile.display_name}
                  </span>
                </button>

                {profileMenuOpen && (
                  <div
                    className="absolute right-0 mt-2 w-64 card-surface p-2 shadow-2xl z-50 space-y-1"
                    onMouseLeave={() => setProfileMenuOpen(false)}
                  >
                    <div className="px-3 py-2 border-b border-[var(--border-subtle)] space-y-1.5">
                      <p className="text-sm font-semibold truncate">{profile.display_name}</p>
                      <p className="text-xs text-[var(--text-muted)]">@{profile.username}</p>
                      <div className="flex items-center gap-2">
                        <RankBadge rank={profile.rank_level} />
                        <span className="text-xs font-semibold text-indigo-400">
                          {profile.reputation_points} pts
                        </span>
                      </div>
                    </div>
                    <Link
                      href={`/profile/${profile.username}`}
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-white/5"
                    >
                      <UserIcon className="w-4 h-4" /> {t('nav.profile')}
                    </Link>
                    <Link
                      href="/store"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center justify-between px-3 py-2 rounded-lg text-sm text-amber-300 hover:bg-amber-500/10"
                    >
                      <span className="flex items-center gap-2">
                        <ShoppingBag className="w-4 h-4" /> {t('nav.store')}
                      </span>
                      <span className="text-xs font-bold">
                        {(profile.coin_balance ?? 0).toLocaleString()}
                      </span>
                    </Link>
                    <Link
                      href="/settings"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-white/5"
                    >
                      <Settings className="w-4 h-4" /> {t('nav.settings')}
                    </Link>
                    {(user.role === 'admin' || user.role === 'moderator') && (
                      <Link
                        href="/admin"
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-amber-300 hover:bg-amber-500/10"
                      >
                        <ShieldAlert className="w-4 h-4" /> Admin Dashboard
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void signOut(false)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-rose-400 hover:bg-rose-500/10"
                    >
                      <LogOut className="w-4 h-4" /> {t('auth.logout')}
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="px-3 py-2 rounded-xl text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {t('auth.login')}
              </Link>
              <Link
                href="/register"
                className="hidden sm:inline-flex px-3.5 py-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-sm font-semibold hover:bg-indigo-500/20 transition whitespace-nowrap"
              >
                {t('auth.register')}
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-3 space-y-3">
          <form onSubmit={handleSearch} className="flex items-center relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('common.searchPlaceholder')}
              className="input-surface w-full pl-9 pr-3 py-2 text-sm"
            />
          </form>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {[
              { href: '/feed', label: t('nav.home') },
              { href: '/explore', label: t('nav.explore') },
              { href: '/categories', label: t('nav.categories') },
              { href: '/experts', label: t('nav.experts') },
              { href: '/leaderboard', label: t('nav.leaderboard') },
              { href: '/store', label: t('nav.store') },
              { href: '/saved', label: t('nav.saved') },
              { href: '/help', label: 'Help Center' },
              { href: '/guidelines', label: 'Guidelines' },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`px-3 py-2 rounded-lg flex items-center gap-2 ${
                  pathname === item.href
                    ? 'bg-indigo-600/20 text-indigo-300 font-semibold'
                    : 'bg-white/5 text-[var(--text-secondary)]'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
