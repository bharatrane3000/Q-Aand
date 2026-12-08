import React from 'react';
import Link from 'next/link';
import { Search, Users, MessageSquare, HelpCircle, BadgeCheck } from 'lucide-react';
import { fetchCategories, fetchQuestionsFeed, type FeedSort } from '@globalqa/supabase';
import type { Answer, Category, Profile, Question } from '@globalqa/shared';
import {
  createServerSupabaseClient,
  isServerSupabaseConfigured,
} from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';
import { QuestionCard } from '@/components/ui/QuestionCard';
import { Avatar } from '@/components/ui/Avatar';
import { ContributionTierBadge, RankBadge } from '@/components/ui/RankBadge';

export const dynamic = 'force-dynamic';

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    tab?: string;
    category?: string;
    tag?: string;
    sort?: string;
  }>;
}) {
  const { q = '', tab = 'questions', category = 'all', tag = '', sort = 'latest' } =
    await searchParams;

  let categories: Category[] = [];
  let questions: Question[] = [];
  let answers: Array<Answer & { question?: { id: string; title: string } }> = [];
  let profiles: Profile[] = [];

  if (isServerSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      categories = await fetchCategories(supabase);

      if (tab === 'questions' || !tab) {
        if (tag) {
          const { data: tagRow } = await supabase
            .from('tags')
            .select('id')
            .eq('slug', tag)
            .maybeSingle();
          if (tagRow) {
            const { data: qt } = await supabase
              .from('question_tags')
              .select('question_id')
              .eq('tag_id', tagRow.id);
            const qIds = (qt ?? []).map((r) => r.question_id as string);
            if (qIds.length > 0) {
              const { data: qData } = await supabase
                .from('questions')
                .select(
                  '*, author:profiles!questions_author_id_fkey(*), category:categories!questions_category_id_fkey(*)'
                )
                .in('id', qIds)
                .neq('status', 'removed');
              questions = (qData ?? []) as Question[];
            }
          }
        } else {
          questions = await fetchQuestionsFeed(supabase, {
            sort: (sort as FeedSort) || 'latest',
            categorySlug: category,
            search: q,
            limit: 30,
          });
        }
      } else if (tab === 'answers') {
        let aQuery = supabase
          .from('answers')
          .select(
            '*, author:profiles!answers_author_id_fkey(*), question:questions!answers_question_id_fkey(id, title)'
          )
          .eq('is_removed', false)
          .order('vote_score', { ascending: false })
          .limit(25);
        if (q.trim()) aQuery = aQuery.ilike('body', `%${q.trim()}%`);
        const { data } = await aQuery;
        answers = (data ?? []) as Array<Answer & { question?: { id: string; title: string } }>;
      } else if (tab === 'users' || tab === 'experts') {
        let pQuery = supabase
          .from('profiles')
          .select('*')
          .order('reputation_points', { ascending: false })
          .limit(36);
        if (tab === 'experts') {
          pQuery = pQuery.eq('contribution_tier', 'verified_expert');
        }
        if (q.trim()) {
          pQuery = pQuery.or(
            `username.ilike.%${q.trim()}%,display_name.ilike.%${q.trim()}%,bio.ilike.%${q.trim()}%,expert_headline.ilike.%${q.trim()}%`
          );
        }
        const { data } = await pQuery;
        profiles = (data ?? []) as Profile[];
      }
    } catch {
      // Gracefully fall back to empty results
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">Explore & Global Search</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Search across questions, solutions, contributors, and verified domain experts.
          </p>
        </div>

        {/* Search & Filter Form */}
        <form method="GET" action="/explore" className="card-surface p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3" />
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search questions, answers, users, or experts..."
              className="input-surface w-full pl-10 pr-3 py-2 text-sm"
            />
          </div>
          <select
            name="category"
            defaultValue={category}
            className="input-surface px-3 py-2 text-sm"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <select name="sort" defaultValue={sort} className="input-surface px-3 py-2 text-sm flex-1">
              <option value="latest">Latest</option>
              <option value="popular">Popular</option>
              <option value="trending">Trending</option>
              <option value="unanswered">Unanswered</option>
              <option value="solved">Solved</option>
            </select>
            <input type="hidden" name="tab" value={tab} />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold"
            >
              Search
            </button>
          </div>
        </form>

        {/* Search Target Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'questions', label: 'Questions', icon: HelpCircle },
            { key: 'answers', label: 'Answers', icon: MessageSquare },
            { key: 'users', label: 'Users', icon: Users },
            { key: 'experts', label: 'Verified Experts', icon: BadgeCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <Link
                key={item.key}
                href={`/explore?tab=${item.key}&q=${encodeURIComponent(q)}&category=${category}&sort=${sort}`}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                  active
                    ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                    : 'bg-[var(--bg-secondary)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        {/* Results */}
        {tab === 'questions' && (
          <div className="space-y-3">
            {tag && (
              <div className="text-xs text-indigo-300">
                Filtering by tag <span className="font-semibold">#{tag}</span> •{' '}
                <Link href="/explore" className="underline">Clear filter</Link>
              </div>
            )}
            {questions.length === 0 ? (
              <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
                No matching questions found.
              </div>
            ) : (
              questions.map((item) => <QuestionCard key={item.id} question={item} />)
            )}
          </div>
        )}

        {tab === 'answers' && (
          <div className="space-y-3">
            {answers.length === 0 ? (
              <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
                No matching answers found.
              </div>
            ) : (
              answers.map((ans) => (
                <Link
                  key={ans.id}
                  href={`/questions/${ans.question?.id ?? ans.question_id}#answer-${ans.id}`}
                  className="block card-surface p-4 hover:border-indigo-500/40 space-y-2"
                >
                  <div className="text-xs text-indigo-400 font-semibold">
                    In: {ans.question?.title ?? 'Question'}
                  </div>
                  <p className="text-sm text-[var(--text-secondary)] line-clamp-3">{ans.body}</p>
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                    <span>Vote Score: {ans.vote_score}</span>
                    {ans.author && <span>• By {ans.author.display_name}</span>}
                  </div>
                </Link>
              ))
            )}
          </div>
        )}

        {(tab === 'users' || tab === 'experts') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {profiles.length === 0 ? (
              <div className="col-span-full card-surface p-8 text-center text-sm text-[var(--text-muted)]">
                No matching contributors found.
              </div>
            ) : (
              profiles.map((p) => (
                <Link
                  key={p.id}
                  href={`/profile/${p.username}`}
                  className="card-surface p-4 hover:border-indigo-500/40 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <Avatar src={p.avatar_url} name={p.display_name} size={44} />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{p.display_name}</div>
                      <div className="text-xs text-[var(--text-muted)]">@{p.username}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <RankBadge rank={p.rank_level} />
                    <ContributionTierBadge tier={p.contribution_tier} />
                  </div>
                  {p.expert_headline && (
                    <p className="text-xs text-emerald-300 font-medium">{p.expert_headline}</p>
                  )}
                  <div className="text-xs text-[var(--text-muted)] flex justify-between pt-1 border-t border-[var(--border-subtle)]">
                    <span>{p.reputation_points.toLocaleString()} pts</span>
                    <span>{p.answers_count} answers</span>
                    <span>{p.best_answers_count} best</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
