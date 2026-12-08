'use client';

import React, { useState } from 'react';
import { Bot, Languages, Loader2, Sparkles } from 'lucide-react';

export function AiAssistPanel({
  mode,
  title,
  text,
  targetLanguage = 'en',
  onApplySuggestion,
}: {
  mode: 'ask' | 'discussion' | 'translate';
  title?: string;
  text: string;
  targetLanguage?: string;
  onApplySuggestion?: (output: { improvedText?: string; suggestedTags?: string[] }) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    label: string;
    content: string;
    suggestedTags?: string[];
  } | null>(null);
  const [error, setError] = useState('');

  const runAction = async (
    action:
      | 'improve_question'
      | 'suggest_tags'
      | 'summarize_discussion'
      | 'translate_assist'
  ) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, title, text, targetLanguage }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'AI assist unavailable');
        return;
      }
      setResult(data);
    } catch {
      setError('Failed to reach AI assistance service');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="elevated-surface p-3.5 space-y-2.5 border border-cyan-500/25">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
          <Bot className="w-4 h-4" />
          <span>Optional AI Assistance</span>
          <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-[10px] border border-cyan-500/30">
            AI-Assisted • Not Verified Human Expertise
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {mode === 'ask' && (
            <>
              <button
                type="button"
                disabled={loading || text.trim().length < 10}
                onClick={() => void runAction('improve_question')}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" /> Improve Clarity
              </button>
              <button
                type="button"
                disabled={loading || (title ?? text).trim().length < 5}
                onClick={() => void runAction('suggest_tags')}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 disabled:opacity-50"
              >
                Suggest Tags
              </button>
            </>
          )}
          {mode === 'discussion' && (
            <button
              type="button"
              disabled={loading || text.trim().length < 20}
              onClick={() => void runAction('summarize_discussion')}
              className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" /> Summarize Discussion
            </button>
          )}
          {mode === 'translate' && (
            <button
              type="button"
              disabled={loading || text.trim().length < 3}
              onClick={() => void runAction('translate_assist')}
              className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 disabled:opacity-50"
            >
              <Languages className="w-3.5 h-3.5" /> Translation Assistance ({targetLanguage.toUpperCase()})
            </button>
          )}
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Processing...
        </div>
      )}

      {error && <p className="text-xs text-rose-400">{error}</p>}

      {result && (
        <div className="rounded-lg bg-black/25 p-3 space-y-2 border border-white/10 text-xs">
          <div className="font-semibold text-cyan-300">{result.label}</div>
          <p className="whitespace-pre-wrap text-[var(--text-secondary)] leading-relaxed">
            {result.content}
          </p>
          {result.suggestedTags && result.suggestedTags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {result.suggestedTags.map((tag) => (
                <span key={tag} className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                  #{tag}
                </span>
              ))}
            </div>
          )}
          {onApplySuggestion && (
            <button
              type="button"
              onClick={() =>
                onApplySuggestion({
                  improvedText: result.suggestedTags ? undefined : result.content,
                  suggestedTags: result.suggestedTags,
                })
              }
              className="px-2.5 py-1 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white font-medium"
            >
              Apply to Draft
            </button>
          )}
        </div>
      )}
    </div>
  );
}
