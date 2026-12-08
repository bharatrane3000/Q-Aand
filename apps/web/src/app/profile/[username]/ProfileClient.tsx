'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Award,
  Ban,
  Calendar,
  CheckCircle2,
  Globe,
  History,
  MessageCircle,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  formatRelativeTime,
  getNextRankProgress,
  type Profile,
  type Question,
  type ReputationTransaction,
} from '@globalqa/shared';
import { useApp } from '@/components/providers/AppProvider';
import { createWebBrowserClient } from '@/lib/supabase/client';
import { Avatar } from '@/components/ui/Avatar';
import { ContributionTierBadge, RankBadge } from '@/components/ui/RankBadge';
import { QuestionCard } from '@/components/ui/QuestionCard';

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
      <div className="card-surface p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <Avatar src={profile.avatar_url} name={profile.display_name} size={76} />
            <div className="space-y-1.5">
              <h1 className="text-2xl font-bold">{profile.display_name}</h1>
              <div className="text-sm text-[var(--text-muted)]">@{profile.username}</div>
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
