'use client';

import React, { useState } from 'react';
import { BarChart3, CheckCircle2 } from 'lucide-react';
import type { Poll } from '@globalqa/shared';
import { useApp } from '@/components/providers/AppProvider';

export function PollWidget({ poll, onVoted }: { poll: Poll; onVoted?: () => void }) {
  const { user } = useApp();
  const [selected, setSelected] = useState<string | null>(poll.user_voted_option_id ?? null);
  const [localPoll, setLocalPoll] = useState<Poll>(poll);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleVote = async (optionId: string) => {
    if (!user) {
      window.location.href = '/login';
      return;
    }
    if (selected || localPoll.is_closed) return;

    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/polls/${localPoll.id}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optionId }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error || 'Could not submit vote');
        return;
      }
      setSelected(optionId);
      setLocalPoll((prev) => ({
        ...prev,
        total_votes: prev.total_votes + 1,
        options: prev.options?.map((opt) =>
          opt.id === optionId ? { ...opt, votes_count: opt.votes_count + 1 } : opt
        ),
      }));
      onVoted?.();
    } catch {
      setError('Network error while casting poll vote');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card-surface p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-400">
          <BarChart3 className="w-4 h-4" />
          <span>Community Poll</span>
        </div>
        <span className="text-xs text-[var(--text-muted)]">
          {localPoll.total_votes} {localPoll.total_votes === 1 ? 'vote' : 'votes'}
        </span>
      </div>
      <p className="text-sm font-semibold text-[var(--text-primary)]">{localPoll.prompt}</p>
      <div className="space-y-2">
        {(localPoll.options ?? []).map((opt) => {
          const pct =
            localPoll.total_votes > 0
              ? Math.round((opt.votes_count / localPoll.total_votes) * 100)
              : 0;
          const isChosen = selected === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={loading || Boolean(selected) || localPoll.is_closed}
              onClick={() => void handleVote(opt.id)}
              className={`w-full text-left relative overflow-hidden rounded-xl border px-3 py-2 text-sm transition ${
                isChosen
                  ? 'border-indigo-500 bg-indigo-500/15'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-indigo-500/40'
              }`}
            >
              {selected && (
                <div
                  className="absolute inset-y-0 left-0 bg-indigo-500/20 transition-all"
                  style={{ width: `${pct}%` }}
                />
              )}
              <div className="relative flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium">
                  {isChosen && <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />}
                  {opt.label}
                </span>
                {selected && <span className="text-xs font-semibold">{pct}%</span>}
              </div>
            </button>
          );
        })}
      </div>
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}
