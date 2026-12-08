import React from 'react';
import Link from 'next/link';
import { Bookmark } from 'lucide-react';
import type { Question } from '@globalqa/shared';
import {
  createServerSupabaseClient,
  getServerUserContext,
  isServerSupabaseConfigured,
} from '@/lib/supabase/server';
import { AppShell } from '@/components/ui/AppShell';
import { QuestionCard } from '@/components/ui/QuestionCard';

export const dynamic = 'force-dynamic';

export default async function SavedQuestionsPage() {
  const { user } = await getServerUserContext();
  let questions: Question[] = [];

  if (user && isServerSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from('saved_questions')
      .select(
        'question:questions(*, author:profiles!questions_author_id_fkey(*), category:categories!questions_category_id_fkey(*))'
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    questions = (data ?? [])
      .map((row) => (row as unknown as { question: Question }).question)
      .filter(Boolean);
  }

  return (
    <AppShell>
      <div className="space-y-5">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Bookmark className="w-6 h-6 text-indigo-400" />
          <span>Saved Questions</span>
        </h1>

        {questions.length === 0 ? (
          <div className="card-surface p-10 text-center space-y-3">
            <p className="text-sm text-[var(--text-muted)]">
              You have no bookmarked questions yet.
            </p>
            <Link
              href="/feed"
              className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
            >
              Browse Feed
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {questions.map((q) => (
              <QuestionCard key={q.id} question={q} initialSaved />
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
