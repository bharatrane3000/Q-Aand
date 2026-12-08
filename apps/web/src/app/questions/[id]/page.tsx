import React from 'react';
import { notFound } from 'next/navigation';
import { fetchQuestionDetail, type AnswerSort } from '@globalqa/supabase';
import {
  createServerSupabaseClient,
  getServerUserContext,
  isServerSupabaseConfigured,
} from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';
import { QuestionDetailClient } from './QuestionDetailClient';

export const dynamic = 'force-dynamic';

export default async function QuestionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sort?: string }>;
}) {
  const { id } = await params;
  const { sort: rawSort = 'helpful' } = await searchParams;
  const sort: AnswerSort =
    rawSort === 'votes' || rawSort === 'latest' ? rawSort : 'helpful';

  if (!isServerSupabaseConfigured()) {
    return (
      <AppShell>
        <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
          Configure Supabase credentials in apps/web/.env.local to load questions.
        </div>
      </AppShell>
    );
  }

  const supabase = await createServerSupabaseClient();
  const { user } = await getServerUserContext();
  const { question, answers } = await fetchQuestionDetail(supabase, id, sort);

  if (!question) notFound();

  // Increment view count asynchronously
  void supabase.rpc('increment_question_views', { p_question_id: question.id });

  let initialSaved = false;
  if (user) {
    const { data: savedRow } = await supabase
      .from('saved_questions')
      .select('question_id')
      .eq('user_id', user.id)
      .eq('question_id', question.id)
      .maybeSingle();
    initialSaved = Boolean(savedRow);
  }

  return (
    <AppShell>
      <QuestionDetailClient
        initialQuestion={question}
        initialAnswers={answers}
        initialSaved={initialSaved}
        currentSort={sort}
      />
    </AppShell>
  );
}
