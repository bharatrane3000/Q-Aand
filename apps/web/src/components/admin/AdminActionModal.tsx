'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';

export interface ModalPromptConfig {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'emerald' | 'amber' | 'rose' | 'indigo';
  defaultReason?: string;
  reasonPlaceholder?: string;
  requireReason?: boolean;
  showSuspendedUntil?: boolean;
  onConfirm: (payload: { reason: string; suspendedUntil: string | null }) => Promise<void>;
}

const TONE_BTN: Record<ModalPromptConfig['tone'], string> = {
  emerald: 'bg-emerald-600 hover:bg-emerald-500 text-white',
  amber: 'bg-amber-600 hover:bg-amber-500 text-white',
  rose: 'bg-rose-600 hover:bg-rose-500 text-white',
  indigo: 'bg-indigo-600 hover:bg-indigo-500 text-white',
};

export function AdminActionModal({
  config,
  onClose,
}: {
  config: ModalPromptConfig | null;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [suspendedUntil, setSuspendedUntil] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (config) {
      setReason(config.defaultReason ?? '');
      setSuspendedUntil('');
      setSubmitting(false);
    }
  }, [config]);

  useEffect(() => {
    if (!config) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [config, onClose, submitting]);

  if (!config) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (config.requireReason && !reason.trim()) return;
    setSubmitting(true);
    try {
      await config.onConfirm({
        reason: reason.trim(),
        suspendedUntil: suspendedUntil ? new Date(suspendedUntil).toISOString() : null,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="card-surface w-full max-w-md p-5 space-y-4 shadow-2xl border border-[var(--border-subtle)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold">{config.title}</h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">{config.description}</p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg hover:bg-white/10 text-[var(--text-muted)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[var(--text-secondary)]">
              Audit / Review Note {config.requireReason ? '*' : '(optional)'}
            </label>
            <textarea
              rows={3}
              required={Boolean(config.requireReason)}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={config.reasonPlaceholder ?? 'Enter reason or notes for audit log...'}
              className="input-surface w-full px-3 py-2 text-xs"
            />
          </div>

          {config.showSuspendedUntil && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">
                Suspend Until (optional — leave blank for manual reinstatement)
              </label>
              <input
                type="datetime-local"
                value={suspendedUntil}
                onChange={(e) => setSuspendedUntil(e.target.value)}
                className="input-surface w-full px-3 py-2 text-xs"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] text-xs font-semibold hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition ${TONE_BTN[config.tone]}`}
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{config.confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
