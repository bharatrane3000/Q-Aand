'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  CheckCircle2,
  Coins,
  Eye,
  Lock,
  MessageSquare,
  Share2,
  ThumbsUp,
} from 'lucide-react';
import { formatRelativeTime, type Question } from '@globalqa/shared';
import { Avatar } from './Avatar';
import { ContributionTierBadge, RankBadge } from './RankBadge';
import { createWebBrowserClient } from '@/lib/supabase/client';
import { useApp } from '@/components/providers/AppProvider';

export function QuestionCard({
  question,
  initialSaved = false,
}: {
  question: Question;
  initialSaved?: boolean;
}) {
  const { user } = useApp();
  const [saved, setSaved] = useState(initialSaved);
  const [savesCount, setSavesCount] = useState(question.saves_count);
  const [copiedShare, setCopiedShare] = useState(false);

  const toggleSave = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!user) {
      window.location.href = `/login?next=/questions/${question.id}`;
      return;
    }
    const supabase = createWebBrowserClient();
    if (saved) {
      setSaved(false);
      setSavesCount((c) => Math.max(0, c - 1));
      await supabase
        .from('saved_questions')
        .delete()
        .eq('user_id', user.id)
        .eq('question_id', question.id);
    } else {
      setSaved(true);
      setSavesCount((c) => c + 1);
      await supabase
        .from('saved_questions')
        .insert({ user_id: user.id, question_id: question.id });
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    const url = `${window.location.origin}/questions/${question.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: question.title, url });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(url);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 1800);
  };

  const previewText = question.body
    .replace(/```[\s\S]*?```/g, '[code]')
    .replace(/[#*`]/g, '')
    .slice(0, 210);

  return (
    <article className="card-surface p-4 sm:p-5 hover:border-indigo-500/40 transition-colors">
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Metrics column */}
        <div className="flex sm:flex-col items-center sm:items-end justify-start gap-3 sm:gap-2 sm:w-20 shrink-0 text-xs">
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 text-[var(--text-secondary)] font-medium">
            <ThumbsUp className="w-3.5 h-3.5 text-indigo-400" />
            <span>{question.vote_score}</span>
          </div>
          <div
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium border ${
              question.is_solved
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : question.answers_count > 0
                ? 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30'
                : 'bg-white/5 text-[var(--text-muted)] border-transparent'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{question.answers_count}</span>
          </div>
          <div className="hidden sm:flex items-center gap-1 text-[var(--text-muted)]">
            <Eye className="w-3.5 h-3.5" />
            <span>{question.views_count}</span>
          </div>
        </div>

        {/* Main body */}
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {question.category && (
              <Link
                href={`/categories/${question.category.slug}`}
                className="text-xs font-medium px-2.5 py-0.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 transition"
              >
                {question.category.name}
              </Link>
            )}
            {question.is_solved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                <CheckCircle2 className="w-3.5 h-3.5" /> Solved
              </span>
            )}
            {question.status === 'closed' && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
                <Lock className="w-3 h-3" /> Closed
              </span>
            )}
            {question.is_ai_assisted && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                AI-Assisted Draft
              </span>
            )}
            {(question.bounty_coins ?? 0) > 0 && (
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                  question.bounty_awarded_to
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : 'bg-amber-500/15 text-amber-300 border-amber-400/45'
                }`}
              >
                <Coins className="w-3 h-3" />
                {question.bounty_awarded_to
                  ? `${question.bounty_coins} Coins Awarded`
                  : `+${question.bounty_coins} Bounty`}
              </span>
            )}
          </div>

          <Link href={`/questions/${question.id}`} className="block group">
            <h2 className="text-base sm:text-lg font-semibold text-[var(--text-primary)] group-hover:text-indigo-400 transition line-clamp-2">
              {question.title}
            </h2>
          </Link>

          <p className="text-sm text-[var(--text-muted)] line-clamp-2">
            {previewText}
            {question.body.length > 210 ? '...' : ''}
          </p>

          {question.tags && question.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {question.tags.map((tag) => (
                <Link
                  key={tag.id}
                  href={`/explore?tag=${tag.slug}`}
                  className="text-xs px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-[var(--text-secondary)] border border-[var(--border-subtle)]"
                >
                  #{tag.name}
                </Link>
              ))}
            </div>
          )}

          {/* Author & actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
            {question.author ? (
              <Link
                href={`/profile/${question.author.username}`}
                className="flex items-center gap-2 min-w-0"
              >
                <Avatar src={question.author.avatar_url} name={question.author.display_name} size={26} />
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-medium text-[var(--text-primary)] truncate">
                    {question.author.display_name}
                  </span>
                  <RankBadge rank={question.author.rank_level} compact />
                  {question.author.equipped_title && (
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-bold">
                      {question.author.equipped_title}
                    </span>
                  )}
                  {question.author.contribution_tier === 'verified_expert' && (
                    <ContributionTierBadge tier="verified_expert" />
                  )}
                  <span className="text-[var(--text-muted)]">
                    • {formatRelativeTime(question.created_at)}
                  </span>
                </div>
              </Link>
            ) : (
              <span className="text-xs text-[var(--text-muted)]">
                {formatRelativeTime(question.created_at)}
              </span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSave}
                className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg border transition ${
                  saved
                    ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                    : 'bg-white/5 text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)]'
                }`}
                aria-label="Save question"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{savesCount}</span>
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-white/5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition"
                aria-label="Share question"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copiedShare ? 'Copied' : 'Share'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
