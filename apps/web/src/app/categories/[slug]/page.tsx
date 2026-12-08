import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PlusCircle, Trophy } from 'lucide-react';
import { fetchQuestionsFeed } from '@globalqa/supabase';
import type { Category, Question } from '@globalqa/shared';
import { createServerSupabaseClient, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';
import { QuestionCard } from '@/components/ui/QuestionCard';

export const dynamic = 'force-dynamic';

export default async function CategoryDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let category: Category | null = null;
  let questions: Question[] = [];

  if (isServerSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from('categories')
      .select('*')
      .eq('slug', slug)
      .maybeSingle();

    category = (data as Category | null) ?? null;
    if (!category) notFound();

    questions = await fetchQuestionsFeed(supabase, { categorySlug: slug, limit: 30 });
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="card-surface p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-indigo-400 font-semibold uppercase tracking-wider">
              Category
            </div>
            <h1 className="text-2xl font-bold">{category?.name ?? slug}</h1>
            <p className="text-sm text-[var(--text-muted)]">
              {category?.description ?? 'Explore discussions in this category.'}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href={`/leaderboard?scope=category&value=${slug}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold"
            >
              <Trophy className="w-4 h-4 text-amber-400" /> Top Helpers
            </Link>
            <Link
              href="/ask"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
            >
              <PlusCircle className="w-4 h-4" /> Ask Question
            </Link>
          </div>
        </div>

        {questions.length === 0 ? (
          <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
            No questions posted in this category yet.
          </div>
        ) : (
          <div className="space-y-3">
            {questions.map((q) => (
              <QuestionCard key={q.id} question={q} />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
