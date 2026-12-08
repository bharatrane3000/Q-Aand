import React from 'react';
import Link from 'next/link';
import {
  Flame,
  HelpCircle,
  Megaphone,
  PlusCircle,
  Sparkles,
  Trophy,
  CheckCircle2,
} from 'lucide-react';
import { fetchCategories, fetchLeaderboard, fetchQuestionsFeed, type FeedSort } from '@globalqa/supabase';
import type { Announcement, Category, LeaderboardEntry, Poll, Question } from '@globalqa/shared';
import {
  createServerSupabaseClient,
  getServerUserContext,
  isServerSupabaseConfigured,
} from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';
import { QuestionCard } from '@/components/ui/QuestionCard';
import { PollWidget } from '@/components/ui/PollWidget';
import { Avatar } from '@/components/ui/Avatar';
import { RankBadge } from '@/components/ui/RankBadge';

export const dynamic = 'force-dynamic';

const SORT_TABS: Array<{ key: FeedSort; label: string }> = [
  { key: 'latest', label: 'Latest' },
  { key: 'popular', label: 'Popular' },
  { key: 'trending', label: 'Trending' },
  { key: 'unanswered', label: 'Unanswered' },
  { key: 'solved', label: 'Solved' },
];

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; category?: string }>;
}) {
  const { sort: rawSort, category: categorySlug } = await searchParams;
  const sort: FeedSort = SORT_TABS.some((t) => t.key === rawSort)
    ? (rawSort as FeedSort)
    : 'latest';

  const { user, configured } = await getServerUserContext();
  let questions: Question[] = [];
  let categories: Category[] = [];
  let topContributors: LeaderboardEntry[] = [];
  let polls: Poll[] = [];
  let announcements: Announcement[] = [];
  let savedIds = new Set<string>();

  if (configured && isServerSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const [qRes, cRes, lbRes, pollRes, annRes] = await Promise.all([
        fetchQuestionsFeed(supabase, { sort, categorySlug, limit: 25 }),
        fetchCategories(supabase),
        fetchLeaderboard(supabase, 'weekly', 'global', 'all', 5),
        supabase
          .from('polls')
          .select('*, options:poll_options(*)')
          .eq('is_closed', false)
          .order('created_at', { ascending: false })
          .limit(2),
        supabase
          .from('announcements')
          .select('*')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(2),
      ]);
      questions = qRes;
      categories = cRes;
      topContributors = lbRes;
      polls = (pollRes.data ?? []) as Poll[];
      announcements = (annRes.data ?? []) as Announcement[];

      if (user) {
        const { data: savedRows } = await supabase
          .from('saved_questions')
          .select('question_id')
          .eq('user_id', user.id);
        savedIds = new Set((savedRows ?? []).map((r) => r.question_id as string));
      }
    } catch {
      // Handled by empty state below
    }
  }

  const rightRail = (
    <>
      <div className="card-surface p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span>Weekly Top Helpers</span>
          </div>
          <Link href="/leaderboard" className="text-xs text-indigo-400 hover:underline">
            View all
          </Link>
        </div>
        {topContributors.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Be the first to earn reputation points this week!
          </p>
        ) : (
          <div className="space-y-2.5">
            {topContributors.map((entry) => (
              <Link
                key={entry.user_id}
                href={`/profile/${entry.username}`}
                className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-white/5 transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-bold text-[var(--text-muted)] w-4">
                    #{entry.rank_position}
                  </span>
                  <Avatar src={entry.avatar_url} name={entry.display_name} size={28} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{entry.display_name}</div>
                    <RankBadge rank={entry.rank_level} compact />
                  </div>
                </div>
                <span className="text-xs font-bold text-emerald-400 shrink-0">
                  +{entry.period_points}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {polls.map((poll) => (
        <PollWidget key={poll.id} poll={poll} />
      ))}

      <div className="card-surface p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          <span>Become a Verified Expert</span>
        </div>
        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          Have real-world domain credentials? Submit an application for moderator verification and earn a Verified Expert badge.
        </p>
        <Link
          href="/settings?tab=expert"
          className="block text-center py-2 rounded-xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold hover:bg-emerald-600/30 transition"
        >
          Apply for Verification
        </Link>
      </div>
    </>
  );

  return (
    <AppShell rightRail={rightRail}>
      <div className="space-y-5">
        {announcements.map((ann) => (
          <div
            key={ann.id}
            className="card-surface p-4 border-indigo-500/40 bg-indigo-500/10 flex items-start gap-3"
          >
            <Megaphone className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-sm">{ann.title}</div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">{ann.body}</p>
            </div>
          </div>
        ))}

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Global Community Feed</h1>
            <p className="text-sm text-[var(--text-muted)]">
              Ask questions, share insights, and solve challenges across the world.
            </p>
          </div>
          <Link
            href="/ask"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Ask Question</span>
          </Link>
        </div>

        {/* Sort & Category Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {SORT_TABS.map((tab) => {
              const active = sort === tab.key;
              return (
                <Link
                  key={tab.key}
                  href={`/feed?sort=${tab.key}${categorySlug ? `&category=${categorySlug}` : ''}`}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 ${
                    active
                      ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                      : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-indigo-500/30'
                  }`}
                >
                  {tab.key === 'trending' && <Flame className="w-3.5 h-3.5 text-orange-400" />}
                  {tab.key === 'solved' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  {tab.key === 'unanswered' && <HelpCircle className="w-3.5 h-3.5 text-amber-400" />}
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto max-w-full pb-1">
            <Link
              href={`/feed?sort=${sort}`}
              className={`px-2.5 py-1 rounded-lg text-xs whitespace-nowrap ${
                !categorySlug
                  ? 'bg-white/15 text-white font-semibold'
                  : 'bg-white/5 text-[var(--text-muted)]'
              }`}
            >
              All Topics
            </Link>
            {categories.slice(0, 8).map((cat) => (
              <Link
                key={cat.id}
                href={`/feed?sort=${sort}&category=${cat.slug}`}
                className={`px-2.5 py-1 rounded-lg text-xs whitespace-nowrap ${
                  categorySlug === cat.slug
                    ? 'bg-indigo-500/25 text-indigo-300 font-semibold'
                    : 'bg-white/5 text-[var(--text-muted)] hover:text-white'
                }`}
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </div>

        {/* Feed list */}
        {questions.length === 0 ? (
          <div className="card-surface p-10 text-center space-y-3">
            <HelpCircle className="w-10 h-10 text-indigo-400 mx-auto" />
            <h2 className="text-lg font-semibold">No questions in this view yet</h2>
            <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto">
              Start a new conversation! Anyone around the world can answer and earn reputation.
            </p>
            <Link
              href="/ask"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
            >
              <PlusCircle className="w-4 h-4" /> Ask the First Question
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {questions.map((q) => (
              <QuestionCard
                key={q.id}
                question={q}
                initialSaved={savedIds.has(q.id)}
              />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
