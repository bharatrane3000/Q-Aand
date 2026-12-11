'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Award,
  Ban,
  Calendar,
  CheckCircle2,
  Coins,
  Globe,
  History,
  MessageCircle,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  RANK_LEVELS,
  SILVER_CARD_UNLOCK_POINTS,
  formatRelativeTime,
  getNextRankProgress,
  getUserIdCardTheme,
  profileToRankCardData,
  type Profile,
  type Question,
  type ReputationTransaction,
} from '@globalqa/shared';
import { useApp } from '@/components/providers/AppProvider';
import { createWebBrowserClient } from '@/lib/supabase/client';
import { Avatar } from '@/components/ui/Avatar';
import { ContributionTierBadge, RankBadge } from '@/components/ui/RankBadge';
import { QuestionCard } from '@/components/ui/QuestionCard';
import {
  LockedRankIdCardBanner,
  UserRankIdCard,
} from '@/components/ui/UserRankIdCard';

export function ProfileClient({
  profile,
  badges,
  reputationHistory,
  questions,
  initialFollowing,
  initialBlocked,
}: {
  profile: Profile;
  badges: Array<{ id: string; award_reason: string; awarded_at: string; badge: Record<string, unknown> }>;
  reputationHistory: ReputationTransaction[];
  questions: Question[];
  initialFollowing: boolean;
  initialBlocked: boolean;
}) {
  const router = useRouter();
  const { user } = useApp();
  const [following, setFollowing] = useState(initialFollowing);
  const [followersCount, setFollowersCount] = useState(profile.followers_count);
  const [blocked, setBlocked] = useState(initialBlocked);
  const [tab, setTab] = useState<'questions' | 'reputation' | 'badges'>('questions');

  const isOwnProfile = user?.id === profile.id;
  const rankProgress = getNextRankProgress(profile.reputation_points);
  const idCard = profileToRankCardData(profile);
  const cardTheme = getUserIdCardTheme(idCard.rankLevel, idCard.equippedCardSkin);
  const heroThemeClass =
    profile.profile_banner_theme === 'aurora-midnight'
      ? 'border-cyan-500/40 bg-gradient-to-br from-[#0d1c33] via-[#111827] to-[#0a1324]'
      : profile.profile_banner_theme === 'solar-eclipse'
      ? 'border-amber-500/45 bg-gradient-to-br from-[#2b120c] via-[#17121c] to-[#0d0a12]'
      : '';

  const toggleFollow = async () => {
    if (!user) {
      router.push('/login');
      return;
    }
    const supabase = createWebBrowserClient();
    if (following) {
      setFollowing(false);
      setFollowersCount((c) => Math.max(0, c - 1));
      await supabase
        .from('follows')
        .delete()
        .eq('follower_id', user.id)
        .eq('following_id', profile.id);
    } else {
      setFollowing(true);
      setFollowersCount((c) => c + 1);
      await supabase
        .from('follows')
        .insert({ follower_id: user.id, following_id: profile.id });
    }
  };

  const toggleBlock = async () => {
    if (!user) return;
    const supabase = createWebBrowserClient();
    if (blocked) {
      setBlocked(false);
      await supabase
        .from('user_blocks')
        .delete()
        .eq('blocker_id', user.id)
        .eq('blocked_id', profile.id);
    } else {
      setBlocked(true);
      await supabase
        .from('user_blocks')
        .insert({ blocker_id: user.id, blocked_id: profile.id });
    }
  };

  return (
    <div className="space-y-6">
      {/* Profile Hero Card */}
      <div className={`card-surface p-6 space-y-5 ${heroThemeClass}`}>
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <Avatar src={profile.avatar_url} name={profile.display_name} size={76} />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold">{profile.display_name}</h1>
                {profile.equipped_title && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-bold">
                    <Sparkles className="w-3 h-3" /> {profile.equipped_title}
                  </span>
                )}
              </div>
              <div className="text-sm text-[var(--text-muted)] flex flex-wrap items-center gap-2">
                <span>@{profile.username}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  <Coins className="w-3.5 h-3.5" />
                  {(profile.coin_balance ?? 0).toLocaleString()} Helper Coins
                </span>
              </div>
              <div className="flex flex-wrap gap-2 pt-0.5">
                <RankBadge rank={profile.rank_level} />
                <ContributionTierBadge tier={profile.contribution_tier} />
              </div>
              {profile.expert_headline && (
                <p className="text-xs font-semibold text-emerald-300 pt-1">
                  {profile.expert_headline}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {isOwnProfile ? (
              <Link
                href="/settings"
                className="px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold hover:border-indigo-500/40"
              >
                Edit Profile
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void toggleFollow()}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition ${
                    following
                      ? 'bg-white/10 text-white'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                  }`}
                >
                  {following ? (
                    <UserCheck className="w-4 h-4" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  <span>{following ? 'Following' : 'Follow'}</span>
                </button>
                <Link
                  href={`/messages?with=${profile.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold"
                >
                  <MessageCircle className="w-4 h-4" /> Message
                </Link>
                {user && (
                  <button
                    type="button"
                    onClick={() => void toggleBlock()}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-300 text-xs font-semibold"
                  >
                    <Ban className="w-3.5 h-3.5" /> {blocked ? 'Unblock' : 'Block'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {profile.bio && (
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{profile.bio}</p>
        )}

        <div className="flex flex-wrap gap-4 text-xs text-[var(--text-muted)]">
          {profile.country && (
            <span className="inline-flex items-center gap-1">
              <Globe className="w-3.5 h-3.5" /> {profile.country}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" /> Joined{' '}
            {new Date(profile.created_at).toLocaleDateString('en-US', {
              month: 'short',
              year: 'numeric',
            })}
          </span>
          {profile.category_expertise?.length > 0 && (
            <span>Expertise: {profile.category_expertise.join(', ')}</span>
          )}
        </div>

        {/* Rank Progress */}
        <div className="elevated-surface p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">
              {profile.reputation_points.toLocaleString()} Reputation Points
            </span>
            <span className="text-[var(--text-muted)]">
              {rankProgress.nextRank
                ? `${rankProgress.pointsToNext.toLocaleString()} pts to ${rankProgress.nextRank.level}`
                : 'Maximum Rank Achieved!'}
            </span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all"
              style={{ width: `${rankProgress.progressPercent}%` }}
            />
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 pt-2">
          {[
            { label: 'Questions', val: profile.questions_count },
            { label: 'Answers', val: profile.answers_count },
            { label: 'Best Answers', val: profile.best_answers_count },
            { label: 'Helpful', val: profile.helpful_contributions_count },
            { label: 'Followers', val: followersCount },
            { label: 'Following', val: profile.following_count },
          ].map((stat) => (
            <div key={stat.label} className="elevated-surface p-3 text-center">
              <div className="text-lg font-bold">{stat.val}</div>
              <div className="text-[11px] text-[var(--text-muted)]">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Collectible Rank ID Card (Silver Helper & Above) */}
      {idCard.unlocked ? (
        <section
          id="rank-id-card"
          className="card-surface p-6 overflow-hidden relative bg-gradient-to-br from-[#090e1c] via-[#0d1426] to-[#070a12]"
          style={{ borderColor: `${cardTheme.framePrimary}55` }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-[auto_1fr] gap-8 items-center">
            <div className="flex justify-center">
              <UserRankIdCard card={idCard} variant="hero" />
            </div>

            <div className="space-y-4">
              <div className="space-y-1">
                <div
                  className="text-[11px] font-extrabold uppercase tracking-[0.2em]"
                  style={{ color: cardTheme.frameHighlight }}
                >
                  Official Contributor Pass • {cardTheme.editionTitle}
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">
                  {profile.display_name}&apos;s GlobalQA Shield ID Card
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                  Awarded automatically upon reaching Silver Helper (500+ reputation) and upgraded
                  through Gold, Diamond, and Legend ranks as community impact grows.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: 'Card Serial', value: idCard.serialId },
                  { label: 'Edition', value: idCard.rankLevel },
                  { label: 'Best Answers', value: String(idCard.bestAnswersCount) },
                  { label: 'Lifetime Pts', value: idCard.reputationPoints.toLocaleString() },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      {item.label}
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-white mt-0.5 truncate">
                      {item.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Collectible Shield Progression
                </div>
                <div className="flex flex-wrap gap-2">
                  {RANK_LEVELS.filter((r) => r.minPoints >= SILVER_CARD_UNLOCK_POINTS).map(
                    (tier) => {
                      const t = getUserIdCardTheme(tier.level);
                      const achieved = idCard.reputationPoints >= tier.minPoints;
                      const isCurrent = idCard.rankLevel === tier.level;
                      return (
                        <span
                          key={tier.level}
                          style={{
                            borderColor: achieved ? `${t.framePrimary}88` : 'rgba(148,163,184,0.2)',
                            backgroundColor: isCurrent ? `${t.framePrimary}22` : 'rgba(255,255,255,0.03)',
                            color: achieved ? t.frameHighlight : '#64748b',
                          }}
                          className="px-2.5 py-1 rounded-full border text-[11px] font-bold"
                        >
                          {achieved ? '✓ ' : '🔒 '}
                          {tier.level} ({tier.minPoints.toLocaleString()}+)
                        </span>
                      );
                    }
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <LockedRankIdCardBanner
          reputationPoints={profile.reputation_points}
          displayName={profile.display_name}
        />
      )}

      {/* Tabs */}
      <div className="flex gap-2">
        {[
          { key: 'questions', label: `Questions (${questions.length})`, icon: CheckCircle2 },
          { key: 'reputation', label: `Reputation Ledger (${reputationHistory.length})`, icon: History },
          { key: 'badges', label: `Badges (${badges.length})`, icon: Award },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as 'questions' | 'reputation' | 'badges')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border ${
                tab === item.key
                  ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                  : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'questions' && (
        <div className="space-y-3">
          {questions.length === 0 ? (
            <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
              No questions posted yet.
            </div>
          ) : (
            questions.map((q) => <QuestionCard key={q.id} question={q} />)
          )}
        </div>
      )}

      {tab === 'reputation' && (
        <div className="card-surface divide-y divide-[var(--border-subtle)]">
          {reputationHistory.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-muted)]">
              No reputation transactions recorded yet.
            </div>
          ) : (
            reputationHistory.map((tx) => (
              <div key={tx.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">
                    {tx.reason || tx.event_type.replace(/_/g, ' ')}
                  </div>
                  <div className="text-[var(--text-muted)]">
                    {formatRelativeTime(tx.created_at)} • Balance after: {tx.balance_after} pts
                  </div>
                </div>
                <span
                  className={`font-bold text-sm ${
                    tx.points_delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {tx.points_delta >= 0 ? `+${tx.points_delta}` : tx.points_delta}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'badges' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {badges.length === 0 ? (
            <div className="col-span-full card-surface p-8 text-center text-sm text-[var(--text-muted)]">
              No badges earned yet.
            </div>
          ) : (
            badges.map((ub) => (
              <div key={ub.id} className="card-surface p-4 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-amber-300">
                  <Award className="w-4 h-4" />
                  <span>{String(ub.badge?.name ?? 'Badge')}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {String(ub.badge?.description ?? ub.award_reason)}
                </p>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Awarded {formatRelativeTime(ub.awarded_at)}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
