'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Coins,
  Lightbulb,
  Loader2,
  Plus,
  Send,
  X,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  type AttachmentMeta,
  type Category,
} from '@globalqa/shared';
import { AppShell } from '@/components/ui/AppShell';
import { AiAssistPanel } from '@/components/ui/AiAssistPanel';
import { AttachmentList, AttachmentPickerBar } from '@/components/ui/AttachmentList';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';
import { uploadAttachmentFiles, uploadFolderAsZip } from '@/lib/upload-attachments';
import { useApp } from '@/components/providers/AppProvider';

interface SimilarSuggestion {
  id: string;
  title: string;
  answers_count: number;
  is_solved: boolean;
}

export default function AskQuestionPage() {
  const router = useRouter();
  const { user, profile, refreshUser } = useApp();

  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [languageCode, setLanguageCode] = useState(profile?.preferred_language ?? 'en');
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);
  const [similar, setSimilar] = useState<SimilarSuggestion[]>([]);
  const [isAiAssisted, setIsAiAssisted] = useState(false);
  const [bountyCoins, setBountyCoins] = useState<number>(0);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();
    void supabase
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .then(({ data }) => {
        const list = (data ?? []) as Category[];
        setCategories(list);
        if (list[0]) setCategoryId(list[0].id);
      });
  }, []);

  // Debounced Similar Question Suggestions
  useEffect(() => {
    if (title.trim().length < 5) {
      setSimilar([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/questions/similar?title=${encodeURIComponent(title.trim())}`
        );
        const data = (await res.json()) as { suggestions?: SimilarSuggestion[] };
        setSimilar(data.suggestions ?? []);
      } catch {
        setSimilar([]);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [title]);

  const addTag = () => {
    const clean = tagInput.trim().replace(/^#/, '').slice(0, 32);
    if (!clean || tags.includes(clean) || tags.length >= 5) return;
    setTags((prev) => [...prev, clean]);
    setTagInput('');
  };

  const handleFilesUpload = async (files: File[], isFolder = false) => {
    if (!user || files.length === 0) return;
    setError('');
    setUploading(true);
    try {
      const remainingSlots = 10 - attachments.length;
      const result = isFolder
        ? await uploadFolderAsZip({
            files,
            bucket: 'question-attachments',
            userId: user.id,
            remainingSlots,
          })
        : await uploadAttachmentFiles({
            files,
            bucket: 'question-attachments',
            userId: user.id,
            remainingSlots,
          });
      if (result.uploaded.length > 0) {
        setAttachments((prev) => [...prev, ...result.uploaded]);
      }
      if (result.error) setError(result.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload attachment');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!user) {
      router.push('/login?next=/ask');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          body,
          category_id: categoryId,
          tags,
          attachments,
          language_code: languageCode,
          is_ai_assisted: isAiAssisted,
          bounty_coins: bountyCoins,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not publish question');
        return;
      }
      await refreshUser();
      router.push(`/questions/${data.question.id}`);
    } catch {
      setError('Network error submitting question');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Ask the Global Community</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Be clear and specific so contributors worldwide can give you reliable, actionable answers.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="card-surface p-5 sm:p-6 space-y-5">
          {/* Title */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              Question Title (10–240 characters)
            </label>
            <input
              type="text"
              required
              minLength={10}
              maxLength={240}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., How should I design PostgreSQL Row Level Security for multi-tenant apps?"
              className="input-surface w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          {/* Live Similar Question Suggestions */}
          {similar.length > 0 && (
            <div className="elevated-surface p-3.5 space-y-2 border border-amber-500/30">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                <Lightbulb className="w-4 h-4" />
                <span>Similar questions already exist — check if your answer is here:</span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {similar.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <Link
                      href={`/questions/${s.id}`}
                      target="_blank"
                      className="text-indigo-300 hover:underline truncate"
                    >
                      {s.title}
                    </Link>
                    <span className="text-[var(--text-muted)] shrink-0">
                      {s.answers_count} answers {s.is_solved ? '• Solved' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Category & Language */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Category
              </label>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="input-surface w-full px-3.5 py-2.5 text-sm"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Question Language
              </label>
              <select
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                className="input-surface w-full px-3.5 py-2.5 text-sm"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Detailed Description (Markdown &amp; ```code``` supported)
              </label>
              <button
                type="button"
                onClick={() =>
                  setBody((b) => `${b}\n\n\`\`\`typescript\n// paste snippet here\n\`\`\``)
                }
                className="text-xs text-indigo-400 hover:underline"
              >
                + Insert Code Block
              </button>
            </div>
            <textarea
              required
              minLength={20}
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Explain what you're trying to solve, context, constraints, and what you've already tried..."
              className="input-surface w-full px-3.5 py-2.5 text-sm font-sans leading-relaxed"
            />
          </div>

          {/* Optional AI Assist */}
          <AiAssistPanel
            mode="ask"
            title={title}
            text={body}
            onApplySuggestion={({ improvedText, suggestedTags }) => {
              if (improvedText) {
                setBody(improvedText);
                setIsAiAssisted(true);
              }
              if (suggestedTags) {
                setTags((prev) => [...new Set([...prev, ...suggestedTags])].slice(0, 5));
              }
            }}
          />

          {/* Tags */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              Tags (up to 5)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag();
                  }
                }}
                placeholder="e.g. postgresql, nextjs, nutrition"
                className="input-surface flex-1 px-3.5 py-2 text-sm"
              />
              <button
                type="button"
                onClick={addTag}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" /> Add
              </button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 text-xs"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                      aria-label={`Remove tag ${t}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Attachments */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              Files, Documents, APK, Software &amp; Folders
            </label>
            <AttachmentPickerBar
              uploading={uploading}
              count={attachments.length}
              onSelectFiles={(files) => void handleFilesUpload(files, false)}
              onSelectFolder={(files) => void handleFilesUpload(files, true)}
            />
            <AttachmentList
              attachments={attachments}
              onRemove={(path) => setAttachments((prev) => prev.filter((a) => a.path !== path))}
            />
          </div>

          {/* Optional Helper Coin Bounty */}
          <div className="elevated-surface p-4 space-y-2 border border-amber-500/25">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Coins className="w-4 h-4 text-amber-400" />
                <span>Optional Question Bounty (Rewards the Best Answer)</span>
              </label>
              <span className="text-[11px] text-[var(--text-muted)]">
                Your Balance:{' '}
                <strong className="text-amber-300">
                  {(profile?.coin_balance ?? 0).toLocaleString()} Coins
                </strong>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[0, 25, 50, 100, 250].map((amt) => {
                const disabled = amt > 0 && (profile?.coin_balance ?? 0) < amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    disabled={disabled}
                    onClick={() => setBountyCoins(amt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                      bountyCoins === amt
                        ? 'bg-amber-500/20 text-amber-200 border-amber-400/60'
                        : 'bg-white/5 border-[var(--border-subtle)] text-[var(--text-secondary)] disabled:opacity-40'
                    }`}
                  >
                    {amt === 0 ? 'No Bounty' : `+${amt} Coins`}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || uploading}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>Publish Question</span>
          </button>
        </form>
      </div>
    </AppShell>
  );
}
