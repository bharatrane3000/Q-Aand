'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, FileCheck2, Lock, LockOpen, Search, Sparkles } from 'lucide-react';
import type {
  AdminAnswerRow,
  AdminAppealRow,
  AdminCommentRow,
  AdminQuestionRow,
  ExpertApplication,
  ReportItem,
} from './types';

export function AdminContentTab({
  questions,
  answers,
  comments,
  onModerateContent,
  onToggleQuestionStatus,
  onMarkAnswerHelpful,
}: {
  questions: AdminQuestionRow[];
  answers: AdminAnswerRow[];
  comments: AdminCommentRow[];
  onModerateContent: (
    targetType: 'question' | 'answer' | 'comment',
    targetId: string,
    remove: boolean
  ) => void;
  onToggleQuestionStatus: (question: AdminQuestionRow) => void;
  onMarkAnswerHelpful: (answerId: string) => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<'questions' | 'answers' | 'comments'>('questions');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'removed'>('all');

  const qFiltered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return questions.filter((q) => {
      if (statusFilter === 'live' && q.status === 'removed') return false;
      if (statusFilter === 'removed' && q.status !== 'removed') return false;
      if (!term) return true;
      return (
        q.title.toLowerCase().includes(term) ||
        (q.author?.username ?? '').toLowerCase().includes(term)
      );
    });
  }, [questions, query, statusFilter]);

  const aFiltered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return answers.filter((a) => {
      if (statusFilter === 'live' && a.is_removed) return false;
      if (statusFilter === 'removed' && !a.is_removed) return false;
      if (!term) return true;
      return (
        a.body.toLowerCase().includes(term) ||
        (a.author?.username ?? '').toLowerCase().includes(term)
      );
    });
  }, [answers, query, statusFilter]);

  const cFiltered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return comments.filter((c) => {
      if (statusFilter === 'live' && c.is_removed) return false;
      if (statusFilter === 'removed' && !c.is_removed) return false;
      if (!term) return true;
      return (
        c.body.toLowerCase().includes(term) ||
        (c.author?.username ?? '').toLowerCase().includes(term)
      );
    });
  }, [comments, query, statusFilter]);

  return (
    <div className="space-y-4">
      <div className="card-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              ['questions', `Questions (${questions.length})`],
              ['answers', `Answers (${answers.length})`],
              ['comments', `Comments (${comments.length})`],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setSubTab(k)}
              className={`px-3 py-1.5 rounded-xl font-semibold border transition ${
                subTab === k
                  ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-300'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search text or @author..."
              className="input-surface pl-8 pr-3 py-1.5 text-xs w-52"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'live' | 'removed')}
            className="input-surface px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Status</option>
            <option value="live">Live Only</option>
            <option value="removed">Removed Only</option>
          </select>
        </div>
      </div>

      {subTab === 'questions' && (
        <div className="card-surface divide-y divide-[var(--border-subtle)] text-xs">
          {qFiltered.length === 0 ? (
            <p className="p-6 text-center text-[var(--text-muted)]">No questions match filters.</p>
          ) : (
            qFiltered.map((q) => (
              <div key={q.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/questions/${q.id}`}
                    className="font-semibold text-sm hover:text-indigo-400 inline-flex items-center gap-1.5"
                  >
                    <span className="truncate">{q.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                  </Link>
                  <div className="text-[var(--text-muted)] mt-0.5">
                    @{q.author?.username ?? 'unknown'} • Status:{' '}
                    <span className="uppercase font-semibold">{q.status}</span> •{' '}
                    {q.answers_count ?? 0} answers • {q.vote_score ?? 0} score
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {q.status !== 'removed' && (
                    <button
                      type="button"
                      onClick={() => onToggleQuestionStatus(q)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 font-semibold"
                    >
                      {q.status === 'closed' ? (
                        <>
                          <LockOpen className="w-3 h-3" /> Reopen
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" /> Close
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onModerateContent('question', q.id, q.status !== 'removed')}
                    className={`px-3 py-1.5 rounded-lg font-semibold ${
                      q.status === 'removed'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {q.status === 'removed' ? 'Restore' : 'Remove'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'answers' && (
        <div className="card-surface divide-y divide-[var(--border-subtle)] text-xs">
          {aFiltered.length === 0 ? (
            <p className="p-6 text-center text-[var(--text-muted)]">No answers match filters.</p>
          ) : (
            aFiltered.map((a) => (
              <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 text-[var(--text-primary)]">{a.body}</div>
                  <div className="text-[var(--text-muted)] mt-1 flex flex-wrap items-center gap-2">
                    <span>@{a.author?.username ?? 'unknown'}</span>
                    <span>• {a.is_removed ? 'REMOVED' : 'LIVE'}</span>
                    <span>• {a.vote_score ?? 0} votes</span>
                    {a.is_best_answer && (
                      <span className="text-emerald-300 font-semibold">• Best Answer</span>
                    )}
                    <Link
                      href={`/questions/${a.question_id}`}
                      className="text-indigo-400 hover:underline inline-flex items-center gap-1"
                    >
                      View Thread <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!a.is_removed && (
                    <button
                      type="button"
                      onClick={() => void onMarkAnswerHelpful(a.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 font-semibold"
                    >
                      <Sparkles className="w-3 h-3" /> Helpful (+15)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onModerateContent('answer', a.id, !a.is_removed)}
                    className={`px-3 py-1.5 rounded-lg font-semibold ${
                      a.is_removed
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-rose-500/15 text-rose-300'
                    }`}
                  >
                    {a.is_removed ? 'Restore' : 'Remove'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {subTab === 'comments' && (
        <div className="card-surface divide-y divide-[var(--border-subtle)] text-xs">
          {cFiltered.length === 0 ? (
            <p className="p-6 text-center text-[var(--text-muted)]">No comments match filters.</p>
          ) : (
            cFiltered.map((c) => (
              <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-[var(--text-primary)]">{c.body}</div>
                  <div className="text-[var(--text-muted)] mt-1 flex items-center gap-2">
                    <span>@{c.author?.username ?? 'unknown'}</span>
                    <span>• {c.is_removed ? 'REMOVED' : 'LIVE'}</span>
                    {c.is_helpful && <span className="text-emerald-300">• Helpful</span>}
                    <Link
                      href={`/questions/${c.question_id}`}
                      className="text-indigo-400 hover:underline inline-flex items-center gap-1"
                    >
                      View Thread <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onModerateContent('comment', c.id, !c.is_removed)}
                  className={`px-3 py-1.5 rounded-lg font-semibold shrink-0 ${
                    c.is_removed
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {c.is_removed ? 'Restore' : 'Remove'}
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function AdminExpertsTab({
  applications,
  onExpertDecision,
}: {
  applications: ExpertApplication[];
  onExpertDecision: (
    app: ExpertApplication,
    decision: 'approved' | 'rejected' | 'needs_more_info' | 'under_review'
  ) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'reviewed'>('all');

  const filtered = useMemo(() => {
    return applications.filter((a) => {
      if (filter === 'pending') return a.status === 'pending' || a.status === 'under_review';
      if (filter === 'reviewed') return a.status !== 'pending' && a.status !== 'under_review';
      return true;
    });
  }, [applications, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-xs">
        {(
          [
            ['all', `All Applications (${applications.length})`],
            ['pending', 'Pending Review'],
            ['reviewed', 'Completed'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`px-3 py-1.5 rounded-xl font-semibold border ${
              filter === k
                ? 'bg-amber-500/20 border-amber-500/45 text-amber-300'
                : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
          No expert verification applications in this view.
        </div>
      ) : (
        filtered.map((app) => (
          <div key={app.id} className="card-surface p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold">
                  {app.full_legal_name} — {app.headline}
                </div>
                <div className="text-[var(--text-muted)]">
                  @{app.applicant?.username ?? 'applicant'} • {app.category?.name ?? 'General'} •{' '}
                  {app.years_experience} yrs exp
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white/10 uppercase font-bold">
                {app.status.replace(/_/g, ' ')}
              </span>
            </div>

            <p className="text-[var(--text-secondary)] whitespace-pre-line">
              {app.credentials_summary}
            </p>

            {/* Uploaded Credentials & Links */}
            {(app.proof_urls?.length > 0 || app.supporting_links?.length > 0) && (
              <div className="elevated-surface p-3 space-y-2">
                <div className="font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-cyan-400" /> Supporting Credentials
                </div>
                <div className="flex flex-wrap gap-2">
                  {(app.proof_urls ?? []).map((att, idx) => (
                    <a
                      key={`${att.path}-${idx}`}
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 hover:underline"
                    >
                      {att.name || `Credential File #${idx + 1}`} <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                  {(app.supporting_links ?? []).map((link, idx) => (
                    <a
                      key={`${link}-${idx}`}
                      href={link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-300 hover:underline"
                    >
                      {link} <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {app.reviewer_notes && (
              <div className="text-[var(--text-muted)]">
                <strong>Previous Reviewer Note:</strong> {app.reviewer_notes}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => onExpertDecision(app, 'approved')}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                Approve Verified Expert
              </button>
              <button
                type="button"
                onClick={() => onExpertDecision(app, 'under_review')}
                className="px-3 py-1.5 rounded-lg bg-indigo-500/20 text-indigo-300 font-semibold"
              >
                Mark Under Review
              </button>
              <button
                type="button"
                onClick={() => onExpertDecision(app, 'needs_more_info')}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 font-semibold"
              >
                Request More Info
              </button>
              <button
                type="button"
                onClick={() => onExpertDecision(app, 'rejected')}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-semibold"
              >
                Reject
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function AdminReportsAppealsTab({
  reports,
  appeals,
  onResolveReport,
  onReviewAppeal,
}: {
  reports: ReportItem[];
  appeals: AdminAppealRow[];
  onResolveReport: (
    report: ReportItem,
    status: 'reviewing' | 'resolved_action_taken' | 'dismissed'
  ) => void;
  onReviewAppeal: (appeal: AdminAppealRow, decision: 'approved' | 'rejected') => void;
}) {
  const [reportFilter, setReportFilter] = useState<'all' | 'open' | 'closed'>('all');

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (reportFilter === 'open') return r.status === 'pending' || r.status === 'reviewing';
      if (reportFilter === 'closed') return r.status === 'resolved_action_taken' || r.status === 'dismissed';
      return true;
    });
  }, [reports, reportFilter]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="card-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-sm">Reports Queue ({filteredReports.length})</h2>
          <select
            value={reportFilter}
            onChange={(e) => setReportFilter(e.target.value as 'all' | 'open' | 'closed')}
            className="input-surface px-2.5 py-1 text-xs"
          >
            <option value="all">All Reports</option>
            <option value="open">Pending / Reviewing</option>
            <option value="closed">Resolved / Dismissed</option>
          </select>
        </div>

        {filteredReports.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-6 text-center">No reports in this queue.</p>
        ) : (
          filteredReports.map((r) => (
            <div key={r.id} className="elevated-surface p-3.5 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="font-bold uppercase text-rose-300">
                  {r.target_type} • {r.reason}
                </span>
                <span className="uppercase text-[10px] px-2 py-0.5 rounded bg-white/10">
                  {r.status}
                </span>
              </div>
              <div className="text-[var(--text-muted)]">
                Reported by @{r.reporter?.username ?? 'user'} • Target ID: {r.target_id.slice(0, 8)}...
              </div>
              {r.details && <p>{r.details}</p>}
              {r.resolution_notes && (
                <p className="text-[11px] text-emerald-300">Resolution: {r.resolution_notes}</p>
              )}
              <div className="flex flex-wrap gap-2 pt-1">
                {r.target_type === 'question' && (
                  <Link
                    href={`/questions/${r.target_id}`}
                    className="px-2.5 py-1 rounded bg-indigo-500/15 text-indigo-300 inline-flex items-center gap-1"
                  >
                    Inspect <ExternalLink className="w-3 h-3" />
                  </Link>
                )}
                {r.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => onResolveReport(r, 'reviewing')}
                    className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300"
                  >
                    Mark Reviewing
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onResolveReport(r, 'resolved_action_taken')}
                  className="px-2.5 py-1 rounded bg-emerald-600/80 text-white"
                >
                  Resolve Action
                </button>
                <button
                  type="button"
                  onClick={() => onResolveReport(r, 'dismissed')}
                  className="px-2.5 py-1 rounded bg-white/10"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="card-surface p-4 space-y-3">
        <h2 className="font-bold text-sm">Suspension Appeals ({appeals.length})</h2>
        {appeals.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-6 text-center">No appeals submitted yet.</p>
        ) : (
          appeals.map((a) => (
            <div key={a.id} className="elevated-surface p-3.5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="font-semibold">
                  @{a.appellant?.username ?? 'user'}
                </span>
                <span className="uppercase text-[10px] px-2 py-0.5 rounded bg-white/10">
                  {a.status}
                </span>
              </div>
              <p>{a.appeal_text}</p>
              {a.reviewer_notes && (
                <p className="text-[11px] text-[var(--text-muted)]">Note: {a.reviewer_notes}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onReviewAppeal(a, 'approved')}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                >
                  Approve &amp; Reinstate
                </button>
                <button
                  type="button"
                  onClick={() => onReviewAppeal(a, 'rejected')}
                  className="px-2.5 py-1 rounded bg-rose-600 text-white font-semibold"
                >
                  Reject Appeal
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
