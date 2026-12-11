'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bookmark,
  CheckCircle2,
  Coins,
  Edit3,
  Flag,
  Lock,
  MessageSquare,
  Send,
  Share2,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  formatRelativeTime,
  type Answer,
  type AttachmentMeta,
  type CodeSnippet,
  type Question,
} from '@globalqa/shared';
import { useApp } from '@/components/providers/AppProvider';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';
import { uploadAttachmentFiles, uploadFolderAsZip } from '@/lib/upload-attachments';
import { Avatar } from '@/components/ui/Avatar';
import { AttachmentList, AttachmentPickerBar } from '@/components/ui/AttachmentList';
import { ContributionTierBadge, RankBadge } from '@/components/ui/RankBadge';
import { MarkdownContent } from '@/components/ui/MarkdownContent';
import { AiAssistPanel } from '@/components/ui/AiAssistPanel';

export function QuestionDetailClient({
  initialQuestion,
  initialAnswers,
  initialSaved,
  currentSort,
}: {
  initialQuestion: Question;
  initialAnswers: Answer[];
  initialSaved: boolean;
  currentSort: string;
}) {
  const router = useRouter();
  const { user, profile, language, refreshUser } = useApp();

  const [question, setQuestion] = useState<Question>(initialQuestion);
  const [answers, setAnswers] = useState<Answer[]>(initialAnswers);
  const [saved, setSaved] = useState(initialSaved);
  const [statusError, setStatusError] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [addingBounty, setAddingBounty] = useState(false);

  // Edit question state
  const [editingQuestion, setEditingQuestion] = useState(false);
  const [editTitle, setEditTitle] = useState(initialQuestion.title);
  const [editBody, setEditBody] = useState(initialQuestion.body);

  // Edit answer state
  const [editingAnswerId, setEditingAnswerId] = useState<string | null>(null);
  const [editAnswerBody, setEditAnswerBody] = useState('');

  // Answer submission state
  const [answerBody, setAnswerBody] = useState('');
  const [codeLang, setCodeLang] = useState('typescript');
  const [codeContent, setCodeContent] = useState('');
  const [showCodeEditor, setShowCodeEditor] = useState(false);
  const [answerAttachments, setAnswerAttachments] = useState<AttachmentMeta[]>([]);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);

  // Comment drafts keyed by answerId
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});

  // Report modal state
  const [reportTarget, setReportTarget] = useState<{
    type: 'question' | 'answer' | 'comment';
    id: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [reportMsg, setReportMsg] = useState('');

  // Realtime listener for newly added answers on this question
  useEffect(() => {
    if (!isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();
    const channel = supabase
      .channel(`question-live-${question.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'answers',
          filter: `question_id=eq.${question.id}`,
        },
        () => {
          router.refresh();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [question.id, router]);

  const isOwner = user?.id === question.author_id;
  const isStaff = user?.role === 'admin' || user?.role === 'moderator';
  const canGrantHelpfulBonus =
    isStaff ||
    profile?.contribution_tier === 'verified_expert' ||
    profile?.contribution_tier === 'experienced_contributor';

  const handleVote = async (
    targetType: 'question' | 'answer',
    targetId: string,
    value: 1 | -1
  ) => {
    setStatusError('');
    if (!user) {
      router.push(`/login?next=/questions/${question.id}`);
      return;
    }

    const res = await fetch('/api/votes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_type: targetType, target_id: targetId, value }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusError(data.error || 'Could not apply vote');
      return;
    }
    if (targetType === 'question' && data.target) {
      setQuestion((prev) => ({ ...prev, vote_score: data.target.vote_score }));
    } else if (targetType === 'answer' && data.target) {
      setAnswers((prev) =>
        prev.map((a) =>
          a.id === targetId ? { ...a, vote_score: data.target.vote_score } : a
        )
      );
    }
  };

  const handleToggleSave = async () => {
    if (!user) {
      router.push(`/login?next=/questions/${question.id}`);
      return;
    }
    const supabase = createWebBrowserClient();
    if (saved) {
      setSaved(false);
      await supabase
        .from('saved_questions')
        .delete()
        .eq('user_id', user.id)
        .eq('question_id', question.id);
    } else {
      setSaved(true);
      await supabase
        .from('saved_questions')
        .insert({ user_id: user.id, question_id: question.id });
    }
  };

  const handleShare = async () => {
    const url = window.location.href;
    await navigator.clipboard.writeText(url);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 1800);
  };

  const handleSaveQuestionEdit = async () => {
    setStatusError('');
    const res = await fetch(`/api/questions/${question.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: editTitle, body: editBody }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusError(data.error || 'Update failed');
      return;
    }
    setQuestion((prev) => ({ ...prev, title: editTitle, body: editBody }));
    setEditingQuestion(false);
  };

  const handleQuestionStatus = async (status: 'open' | 'closed' | 'solved') => {
    setStatusError('');
    const res = await fetch(`/api/questions/${question.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusError(data.error || 'Could not update status');
      return;
    }
    setQuestion((prev) => ({
      ...prev,
      status,
      is_solved: status === 'solved' ? true : prev.is_solved,
    }));
  };

  const handleDeleteQuestion = async () => {
    if (!confirm('Delete this question permanently?')) return;
    const res = await fetch(`/api/questions/${question.id}`, { method: 'DELETE' });
    if (res.ok) router.push('/feed');
  };

  const handleUploadAnswerAttachments = async (files: File[], isFolder = false) => {
    if (!user || files.length === 0) return;
    setStatusError('');
    setUploadingAttachment(true);
    try {
      const remainingSlots = 10 - answerAttachments.length;
      const result = isFolder
        ? await uploadFolderAsZip({
            files,
            bucket: 'answer-attachments',
            userId: user.id,
            remainingSlots,
          })
        : await uploadAttachmentFiles({
            files,
            bucket: 'answer-attachments',
            userId: user.id,
            remainingSlots,
          });
      if (result.uploaded.length > 0) {
        setAnswerAttachments((prev) => [...prev, ...result.uploaded]);
      }
      if (result.error) setStatusError(result.error);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to upload attachment');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleSubmitAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError('');
    if (!user) {
      router.push(`/login?next=/questions/${question.id}`);
      return;
    }

    const code_snippets: CodeSnippet[] =
      showCodeEditor && codeContent.trim()
        ? [{ language: codeLang, code: codeContent }]
        : [];

    setSubmittingAnswer(true);
    try {
      const res = await fetch('/api/answers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question_id: question.id,
          body: answerBody,
          code_snippets,
          attachments: answerAttachments,
          language_code: language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusError(data.error || 'Could not submit answer');
        return;
      }
      setAnswers((prev) => [...prev, { ...data.answer, comments: [] }]);
      setAnswerBody('');
      setCodeContent('');
      setShowCodeEditor(false);
      setAnswerAttachments([]);
      router.refresh();
    } finally {
      setSubmittingAnswer(false);
    }
  };

  const handleSelectBestAnswer = async (answerId: string) => {
    setStatusError('');
    const res = await fetch(`/api/answers/${answerId}/best`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId: question.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusError(data.error || 'Failed to select best answer');
      return;
    }
    setQuestion((prev) => ({
      ...prev,
      is_solved: true,
      status: 'solved',
      best_answer_id: answerId,
      bounty_awarded_answer_id:
        (prev.bounty_coins ?? 0) > 0 && !prev.bounty_awarded_to ? answerId : prev.bounty_awarded_answer_id,
      bounty_awarded_to:
        (prev.bounty_coins ?? 0) > 0 && !prev.bounty_awarded_to
          ? answers.find((a) => a.id === answerId)?.author_id ?? prev.bounty_awarded_to
          : prev.bounty_awarded_to,
    }));
    setAnswers((prev) =>
      prev.map((a) => ({ ...a, is_best_answer: a.id === answerId }))
    );
    void refreshUser();
  };

  const handleAddBounty = async (coins: number) => {
    setStatusError('');
    setAddingBounty(true);
    try {
      const res = await fetch('/api/bounties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question_id: question.id, coins }),
      });
      const data = (await res.json()) as {
        error?: string;
        result?: { bounty_coins?: number };
      };
      if (!res.ok) {
        setStatusError(data.error ?? 'Could not attach bounty');
        return;
      }
      setQuestion((prev) => ({
        ...prev,
        bounty_coins: data.result?.bounty_coins ?? (prev.bounty_coins ?? 0) + coins,
      }));
      await refreshUser();
    } finally {
      setAddingBounty(false);
    }
  };

  const handleVerifiedHelpfulBonus = async (answerId: string) => {
    setStatusError('');
    const res = await fetch(`/api/answers/${answerId}/helpful`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      setStatusError(data.error || 'Could not award helpful bonus');
      return;
    }
    setAnswers((prev) =>
      prev.map((a) => (a.id === answerId ? { ...a, helpful_count: a.helpful_count + 1 } : a))
    );
  };

  const handleDeleteAnswer = async (answerId: string) => {
    if (!confirm('Delete your answer?')) return;
    const res = await fetch(`/api/answers/${answerId}`, { method: 'DELETE' });
    if (res.ok) {
      setAnswers((prev) => prev.filter((a) => a.id !== answerId));
    }
  };

  const handleAddComment = async (answerId: string) => {
    const body = (commentDrafts[answerId] ?? '').trim();
    if (!body) return;
    if (!user) {
      router.push(`/login?next=/questions/${question.id}`);
      return;
    }

    const res = await fetch('/api/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answer_id: answerId, question_id: question.id, body }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusError(data.error || 'Could not add comment');
      return;
    }
    setAnswers((prev) =>
      prev.map((a) =>
        a.id === answerId
          ? { ...a, comments: [...(a.comments ?? []), data.comment] }
          : a
      )
    );
    setCommentDrafts((prev) => ({ ...prev, [answerId]: '' }));
  };

  const handleHelpfulComment = async (answerId: string, commentId: string) => {
    const res = await fetch(`/api/comments/${commentId}/helpful`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      setStatusError(data.error || 'Could not mark comment helpful');
      return;
    }
    setAnswers((prev) =>
      prev.map((a) =>
        a.id === answerId
          ? {
              ...a,
              comments: (a.comments ?? []).map((c) =>
                c.id === commentId ? { ...c, is_helpful: true } : c
              ),
            }
          : a
      )
    );
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target_type: reportTarget.type,
        target_id: reportTarget.id,
        reason: reportReason,
        details: reportDetails,
      }),
    });
    if (res.ok) {
      setReportMsg('Report submitted to moderation team. Thank you.');
      setTimeout(() => {
        setReportTarget(null);
        setReportMsg('');
        setReportDetails('');
      }, 1400);
    }
  };

  const discussionText = answers
    .map((a) => `${a.author?.display_name ?? 'Member'}: ${a.body}`)
    .join('\n\n');

  return (
    <div className="space-y-6">
      {statusError && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
          {statusError}
        </div>
      )}

      {/* Question Card */}
      <article className="card-surface p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {question.category && (
              <Link
                href={`/categories/${question.category.slug}`}
                className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/35"
              >
                {question.category.name}
              </Link>
            )}
            {question.is_solved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                <CheckCircle2 className="w-3.5 h-3.5" /> Solved
              </span>
            )}
            {question.status === 'closed' && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35">
                <Lock className="w-3.5 h-3.5" /> Closed
              </span>
            )}
            {(question.bounty_coins ?? 0) > 0 && (
              <span
                className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full border ${
                  question.bounty_awarded_to
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : 'bg-amber-500/15 text-amber-300 border-amber-400/45'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                {question.bounty_awarded_to
                  ? `${question.bounty_coins} Coins Awarded to Best Answer`
                  : `+${question.bounty_coins} Coins Bounty`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(isOwner || isStaff) && (
              <>
                <button
                  type="button"
                  onClick={() => setEditingQuestion((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                {question.status !== 'closed' ? (
                  <button
                    type="button"
                    onClick={() => void handleQuestionStatus('closed')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                  >
                    <Lock className="w-3.5 h-3.5" /> Close
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleQuestionStatus('open')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300"
                  >
                    <Unlock className="w-3.5 h-3.5" /> Reopen
                  </button>
                )}
                {!question.is_solved && (
                  <button
                    type="button"
                    onClick={() => void handleQuestionStatus('solved')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mark Solved
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDeleteQuestion()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </>
            )}
          </div>
        </div>

        {editingQuestion ? (
          <div className="space-y-3">
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="input-surface w-full px-3.5 py-2 text-base font-bold"
            />
            <textarea
              rows={6}
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              className="input-surface w-full px-3.5 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleSaveQuestionEdit()}
                className="px-4 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditingQuestion(false)}
                className="px-4 py-1.5 rounded-xl bg-white/10 text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-snug">
              {question.title}
            </h1>
            {((question.bounty_coins ?? 0) > 0 ||
              (isOwner && question.status === 'open' && !question.is_solved)) && (
              <div className="elevated-surface p-3.5 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                  {(question.bounty_coins ?? 0) > 0 ? (
                    <span className="text-amber-200 font-semibold">
                      {question.bounty_awarded_to
                        ? `Bounty of ${question.bounty_coins} Helper Coins was awarded to the Best Answer author.`
                        : `Active Bounty: Win +${question.bounty_coins} Helper Coins (plus +50 Reputation) when selected as Best Answer!`}
                    </span>
                  ) : (
                    <span className="text-[var(--text-secondary)]">
                      Want faster expert answers? Attach a Helper Coin bounty (your balance:{' '}
                      <strong className="text-amber-300">
                        {(profile?.coin_balance ?? 0).toLocaleString()} Coins
                      </strong>
                      ).
                    </span>
                  )}
                </div>

                {isOwner && question.status === 'open' && !question.is_solved && (
                  <div className="flex flex-wrap gap-1.5">
                    {[25, 50, 100].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        disabled={addingBounty || (profile?.coin_balance ?? 0) < amt}
                        onClick={() => void handleAddBounty(amt)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold disabled:opacity-40"
                      >
                        +{amt} Coins
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <MarkdownContent content={question.body} />
          </>
        )}

        {/* Attachments */}
        {question.attachments && question.attachments.length > 0 && (
          <div className="space-y-2 pt-2">
            <div className="text-xs font-semibold text-[var(--text-muted)]">Attachments</div>
            <AttachmentList attachments={question.attachments} />
          </div>
        )}

        {/* Tags */}
        {question.tags && question.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {question.tags.map((t) => (
              <Link
                key={t.id}
                href={`/explore?tag=${t.slug}`}
                className="text-xs px-2.5 py-0.5 rounded-md bg-white/5 border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              >
                #{t.name}
              </Link>
            ))}
          </div>
        )}

        {/* Translation Assistance (non-destructive) */}
        <AiAssistPanel
          mode="translate"
          text={`${question.title}\n\n${question.body}`}
          targetLanguage={language}
        />

        {/* Footer bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleVote('question', question.id, 1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-indigo-500/20 text-xs font-semibold"
            >
              <ThumbsUp className="w-3.5 h-3.5 text-indigo-400" />
              <span>Upvote</span>
            </button>
            <span className="text-sm font-bold px-2">{question.vote_score}</span>
            <button
              type="button"
              onClick={() => void handleVote('question', question.id, -1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-rose-500/20 text-xs font-semibold"
            >
              <ThumbsDown className="w-3.5 h-3.5 text-rose-400" />
            </button>

            <button
              type="button"
              onClick={() => void handleToggleSave()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${
                saved
                  ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                  : 'bg-white/5 border-transparent'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" /> {saved ? 'Saved' : 'Save'}
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 text-xs font-semibold"
            >
              <Share2 className="w-3.5 h-3.5" /> {copiedShare ? 'Link Copied' : 'Share'}
            </button>

            {user && !isOwner && (
              <button
                type="button"
                onClick={() => setReportTarget({ type: 'question', id: question.id })}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/5 text-xs text-[var(--text-muted)] hover:text-rose-400"
              >
                <Flag className="w-3.5 h-3.5" /> Report
              </button>
            )}
          </div>

          {question.author && (
            <Link
              href={`/profile/${question.author.username}`}
              className="flex items-center gap-2.5"
            >
              <Avatar src={question.author.avatar_url} name={question.author.display_name} size={32} />
              <div className="text-xs">
                <div className="font-semibold flex items-center gap-1.5">
                  <span>{question.author.display_name}</span>
                  <RankBadge rank={question.author.rank_level} compact />
                </div>
                <div className="text-[var(--text-muted)]">
                  Asked {formatRelativeTime(question.created_at)}
                </div>
              </div>
            </Link>
          )}
        </div>
      </article>

      {/* AI Discussion Summary (when multiple answers exist) */}
      {answers.length >= 2 && (
        <AiAssistPanel mode="discussion" text={discussionText} />
      )}

      {/* Answers Header & Sorting */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-indigo-400" />
          <span>
            {answers.length} {answers.length === 1 ? 'Answer' : 'Answers'}
          </span>
        </h2>

        <div className="flex items-center gap-1.5 text-xs">
          {[
            { key: 'helpful', label: 'Most Helpful' },
            { key: 'votes', label: 'Top Votes' },
            { key: 'latest', label: 'Latest' },
          ].map((s) => (
            <Link
              key={s.key}
              href={`/questions/${question.id}?sort=${s.key}`}
              className={`px-3 py-1.5 rounded-xl font-semibold border ${
                currentSort === s.key
                  ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                  : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {s.label}
            </Link>
          ))}
        </div>
      </div>

      {/* Answers List */}
      <div className="space-y-4">
        {answers.length === 0 ? (
          <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
            No answers yet. Share your knowledge below and earn +2 reputation!
          </div>
        ) : (
          answers.map((ans) => (
            <div
              key={ans.id}
              id={`answer-${ans.id}`}
              className={`card-surface p-5 space-y-4 ${
                ans.is_best_answer ? 'border-emerald-500/60 bg-emerald-500/[0.04]' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                {ans.author ? (
                  <Link
                    href={`/profile/${ans.author.username}`}
                    className="flex items-center gap-2.5"
                  >
                    <Avatar src={ans.author.avatar_url} name={ans.author.display_name} size={34} />
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-sm text-[var(--text-primary)]">
                          {ans.author.display_name}
                        </span>
                        <RankBadge rank={ans.author.rank_level} />
                        <ContributionTierBadge tier={ans.author.contribution_tier} />
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        Answered {formatRelativeTime(ans.created_at)}
                        {ans.author.expert_headline ? ` • ${ans.author.expert_headline}` : ''}
                      </div>
                    </div>
                  </Link>
                ) : null}

                {ans.is_best_answer && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/45 text-emerald-300 text-xs font-bold">
                    <CheckCircle2 className="w-4 h-4" /> Best Answer (+50 pts)
                  </span>
                )}
              </div>

              {editingAnswerId === ans.id ? (
                <div className="space-y-3">
                  <textarea
                    rows={5}
                    value={editAnswerBody}
                    onChange={(e) => setEditAnswerBody(e.target.value)}
                    className="input-surface w-full px-3.5 py-2 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/answers/${ans.id}`, {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ body: editAnswerBody }),
                        });
                        const data = await res.json();
                        if (!res.ok) {
                          setStatusError(data.error || 'Could not update answer');
                          return;
                        }
                        setAnswers((prev) =>
                          prev.map((a) =>
                            a.id === ans.id ? { ...a, body: editAnswerBody } : a
                          )
                        );
                        setEditingAnswerId(null);
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                    >
                      Save Answer
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingAnswerId(null)}
                      className="px-3.5 py-1.5 rounded-xl bg-white/10 text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <MarkdownContent content={ans.body} />
              )}

              {ans.code_snippets && ans.code_snippets.length > 0 && (
                <div className="space-y-2">
                  {ans.code_snippets.map((snip, idx) => (
                    <MarkdownContent
                      key={idx}
                      content={`\`\`\`${snip.language}\n${snip.code}\n\`\`\``}
                    />
                  ))}
                </div>
              )}

              {ans.attachments && ans.attachments.length > 0 && (
                <AttachmentList attachments={ans.attachments} />
              )}

              {/* Answer Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)] text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleVote('answer', ans.id, 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-indigo-500/20 font-semibold"
                  >
                    <ThumbsUp className="w-3.5 h-3.5 text-indigo-400" /> Upvote
                  </button>
                  <span className="font-bold px-1">{ans.vote_score}</span>
                  <button
                    type="button"
                    onClick={() => void handleVote('answer', ans.id, -1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20"
                  >
                    <ThumbsDown className="w-3.5 h-3.5 text-rose-400" />
                  </button>

                  {(isOwner || isStaff) && !ans.is_best_answer && (
                    <button
                      type="button"
                      onClick={() => void handleSelectBestAnswer(ans.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/35 font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Select Best Answer
                    </button>
                  )}

                  {canGrantHelpfulBonus && user?.id !== ans.author_id && (
                    <button
                      type="button"
                      onClick={() => void handleVerifiedHelpfulBonus(ans.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 font-semibold"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Helpful Bonus (+15) [{ans.helpful_count}]
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {(user?.id === ans.author_id || isStaff) && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAnswerId(ans.id);
                          setEditAnswerBody(ans.body);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[var(--text-secondary)] hover:bg-white/10"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAnswer(ans.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </button>
                    </>
                  )}
                  {user && user.id !== ans.author_id && (
                    <button
                      type="button"
                      onClick={() => setReportTarget({ type: 'answer', id: ans.id })}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <Flag className="w-3.5 h-3.5" /> Report
                    </button>
                  )}
                </div>
              </div>

              {/* Comments Thread */}
              <div className="pl-3 sm:pl-5 border-l-2 border-[var(--border-subtle)] space-y-2.5">
                {(ans.comments ?? []).map((c) => (
                  <div key={c.id} className="text-xs space-y-1 bg-white/[0.02] p-2.5 rounded-lg">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {c.author?.display_name ?? 'Member'}
                      </span>
                      <div className="flex items-center gap-2">
                        {c.is_helpful ? (
                          <span className="text-emerald-400 font-semibold">✓ Helpful (+3)</span>
                        ) : (
                          user &&
                          user.id !== c.author_id && (
                            <button
                              type="button"
                              onClick={() => void handleHelpfulComment(ans.id, c.id)}
                              className="text-indigo-400 hover:underline"
                            >
                              Mark Helpful (+3)
                            </button>
                          )
                        )}
                      </div>
                    </div>
                    <p className="text-[var(--text-secondary)]">{c.body}</p>
                  </div>
                ))}

                {user && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={commentDrafts[ans.id] ?? ''}
                      onChange={(e) =>
                        setCommentDrafts((prev) => ({ ...prev, [ans.id]: e.target.value }))
                      }
                      placeholder="Add a comment or follow-up clarification..."
                      className="input-surface flex-1 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddComment(ans.id)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold"
                    >
                      Comment
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Submit Answer Form */}
      {question.status !== 'closed' && (
        <form onSubmit={handleSubmitAnswer} className="card-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">Your Answer (+2 reputation)</h3>
            <button
              type="button"
              onClick={() => setShowCodeEditor((v) => !v)}
              className="text-xs text-indigo-400 hover:underline font-medium"
            >
              {showCodeEditor ? 'Hide Code Snippet' : '+ Add Code Snippet'}
            </button>
          </div>

          <textarea
            required
            minLength={10}
            rows={6}
            value={answerBody}
            onChange={(e) => setAnswerBody(e.target.value)}
            placeholder="Write a thorough, clear explanation. Markdown and ```code``` blocks are supported..."
            className="input-surface w-full px-3.5 py-2.5 text-sm"
          />

          {showCodeEditor && (
            <div className="elevated-surface p-3 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--text-muted)]">Language:</span>
                <select
                  value={codeLang}
                  onChange={(e) => setCodeLang(e.target.value)}
                  className="input-surface px-2 py-1 text-xs"
                >
                  <option value="typescript">TypeScript</option>
                  <option value="javascript">JavaScript</option>
                  <option value="python">Python</option>
                  <option value="sql">SQL</option>
                  <option value="bash">Bash</option>
                  <option value="java">Java</option>
                </select>
              </div>
              <textarea
                rows={5}
                value={codeContent}
                onChange={(e) => setCodeContent(e.target.value)}
                placeholder="// Paste code snippet here"
                className="input-surface w-full px-3 py-2 text-xs font-mono"
              />
            </div>
          )}

          <div className="space-y-3">
            <AttachmentPickerBar
              uploading={uploadingAttachment}
              count={answerAttachments.length}
              onSelectFiles={(files) => void handleUploadAnswerAttachments(files, false)}
              onSelectFolder={(files) => void handleUploadAnswerAttachments(files, true)}
            />
            <AttachmentList
              attachments={answerAttachments}
              onRemove={(path) =>
                setAnswerAttachments((prev) => prev.filter((a) => a.path !== path))
              }
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingAnswer || uploadingAttachment}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{submittingAnswer ? 'Submitting...' : 'Submit Answer (+2 pts)'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitReport} className="card-surface max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold">Report Content</h3>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="input-surface w-full px-3 py-2 text-sm"
            >
              <option value="spam">Spam or self-promotion</option>
              <option value="harassment">Harassment or abusive language</option>
              <option value="misinformation">Harmful misinformation</option>
              <option value="vote_manipulation">Vote manipulation</option>
              <option value="duplicate_abuse">Duplicate abuse</option>
              <option value="inappropriate">Inappropriate content</option>
              <option value="other">Other</option>
            </select>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Provide brief context for moderators..."
              className="input-surface w-full px-3 py-2 text-sm"
            />
            {reportMsg && <p className="text-xs text-emerald-400">{reportMsg}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
