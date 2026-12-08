'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileText,
  Lightbulb,
  Loader2,
  Paperclip,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  validateUploadFile,
  type AttachmentMeta,
  type Category,
} from '@globalqa/shared';
import { AppShell } from '@/components/ui/AppShell';
import { AiAssistPanel } from '@/components/ui/AiAssistPanel';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';
import { useApp } from '@/components/providers/AppProvider';

interface SimilarSuggestion {
  id: string;
  title: string;
  answers_count: number;
  is_solved: boolean;
}

export default function AskQuestionPage() {
  const router = useRouter();
  const { user, profile } = useApp();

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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setError('');

    const check = validateUploadFile(file, 'attachment');
    if (!check.valid) {
      setError(check.error);
      return;
    }

    setUploading(true);
    try {
      const supabase = createWebBrowserClient();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${user.id}/${Date.now()}-${safeName}`;
      const { error: upErr } = await supabase.storage
        .from('question-attachments')
        .upload(path, file, { contentType: file.type, upsert: false });

      if (upErr) {
        setError(upErr.message);
        return;
      }

      const { data: pub } = supabase.storage
        .from('question-attachments')
        .getPublicUrl(path);

      setAttachments((prev) => [
        ...prev,
        {
          name: file.name,
          url: pub.publicUrl,
          path,
          mimeType: file.type,
          size: file.size,
        },
      ]);
    } finally {
      setUploading(false);
      e.target.value = '';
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not publish question');
        return;
      }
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
              Images &amp; Supported Documents (PNG, JPG, WEBP, PDF, TXT, MD — max 5MB)
            </label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-indigo-500/40 text-xs font-semibold cursor-pointer">
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Paperclip className="w-4 h-4" />
                )}
                <span>{uploading ? 'Uploading...' : 'Attach File'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf,text/plain,text/markdown"
                  onChange={handleFileUpload}
                  disabled={uploading || attachments.length >= 5}
                  className="hidden"
                />
              </label>
            </div>
            {attachments.length > 0 && (
              <div className="space-y-1.5">
                {attachments.map((att) => (
                  <div
                    key={att.path}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 text-xs"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <FileText className="w-3.5 h-3.5 text-indigo-400" />
                      {att.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((a) => a.path !== att.path))
                      }
                      className="text-rose-400 hover:text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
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
