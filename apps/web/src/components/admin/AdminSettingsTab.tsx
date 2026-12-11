'use client';

import React, { useState } from 'react';
import { Code2, Megaphone, Power, Save, Trash2 } from 'lucide-react';
import type { Announcement, SettingRow } from './types';

function formatFieldLabel(key: string): string {
  return key
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function AdminSettingsTab({
  settingsRows,
  announcements,
  canEdit,
  onSaveSetting,
  onCreateAnnouncement,
  onToggleAnnouncement,
  onDeleteAnnouncement,
}: {
  settingsRows: SettingRow[];
  announcements: Announcement[];
  canEdit: boolean;
  onSaveSetting: (key: string, value: Record<string, unknown>) => Promise<boolean>;
  onCreateAnnouncement: (form: {
    title: string;
    body: string;
    severity: 'info' | 'warning' | 'success';
  }) => Promise<boolean>;
  onToggleAnnouncement: (id: string, isActive: boolean) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;
}) {
  const [annForm, setAnnForm] = useState<{
    title: string;
    body: string;
    severity: 'info' | 'warning' | 'success';
  }>({
    title: '',
    body: '',
    severity: 'info',
  });

  return (
    <div className="space-y-6">
      {/* Announcements Creator + Active List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await onCreateAnnouncement(annForm);
            if (ok) {
              setAnnForm({ title: '', body: '', severity: 'info' });
            }
          }}
          className="card-surface p-5 space-y-3"
        >
          <h2 className="font-bold text-base flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-indigo-400" />
            <span>Publish Platform Announcement</span>
          </h2>
          <input
            type="text"
            required
            placeholder="Announcement Title"
            value={annForm.title}
            onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
            className="input-surface w-full px-3 py-2 text-xs"
          />
          <select
            value={annForm.severity}
            onChange={(e) =>
              setAnnForm({
                ...annForm,
                severity: e.target.value as 'info' | 'warning' | 'success',
              })
            }
            className="input-surface w-full px-3 py-2 text-xs"
          >
            <option value="info">Severity: Info (Indigo)</option>
            <option value="success">Severity: Success / Milestone (Emerald)</option>
            <option value="warning">Severity: Warning / Maintenance (Amber)</option>
          </select>
          <textarea
            rows={3}
            required
            placeholder="Message to global community..."
            value={annForm.body}
            onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })}
            className="input-surface w-full px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
          >
            Publish Banner
          </button>
        </form>

        <div className="card-surface p-5 space-y-3">
          <h2 className="font-bold text-sm">Published Announcements ({announcements.length})</h2>
          {announcements.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">
              No announcements published yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-[280px] overflow-y-auto text-xs">
              {announcements.map((a) => (
                <div key={a.id} className="elevated-surface p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold flex items-center gap-2">
                      <span>{a.title}</span>
                      <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-white/10">
                        {a.severity}
                      </span>
                      {!a.is_active && (
                        <span className="text-[10px] text-[var(--text-muted)]">ARCHIVED</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onToggleAnnouncement(a.id, !a.is_active)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/15 text-amber-300"
                      >
                        <Power className="w-3 h-3" /> {a.is_active ? 'Archive' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteAnnouncement(a.id)}
                        className="p-1 rounded bg-rose-500/15 text-rose-300"
                        aria-label="Delete announcement"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[var(--text-muted)]">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Visual Platform Setting Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {settingsRows.map((row) => (
          <VisualSettingCard
            key={row.key}
            settingKey={row.key}
            description={row.description}
            initialValue={row.value}
            canEdit={canEdit}
            onSave={onSaveSetting}
          />
        ))}
      </div>
    </div>
  );
}

function VisualSettingCard({
  settingKey,
  description,
  initialValue,
  canEdit,
  onSave,
}: {
  settingKey: string;
  description: string;
  initialValue: Record<string, unknown>;
  canEdit: boolean;
  onSave: (key: string, value: Record<string, unknown>) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Record<string, unknown>>(initialValue);
  const [rawMode, setRawMode] = useState(false);
  const [rawJson, setRawJson] = useState(JSON.stringify(initialValue, null, 2));
  const [jsonErr, setJsonErr] = useState('');

  React.useEffect(() => {
    setDraft(initialValue);
    setRawJson(JSON.stringify(initialValue, null, 2));
  }, [initialValue]);

  const handleSave = async () => {
    setJsonErr('');
    if (rawMode) {
      try {
        const parsed = JSON.parse(rawJson) as Record<string, unknown>;
        setDraft(parsed);
        await onSave(settingKey, parsed);
      } catch {
        setJsonErr('Invalid JSON syntax.');
      }
      return;
    }
    await onSave(settingKey, draft);
  };

  return (
    <div className="card-surface p-5 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-bold text-sm">{formatFieldLabel(settingKey)}</div>
          <p className="text-xs text-[var(--text-muted)]">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!rawMode) setRawJson(JSON.stringify(draft, null, 2));
            setRawMode((v) => !v);
            setJsonErr('');
          }}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <Code2 className="w-3 h-3" /> {rawMode ? 'Form View' : 'JSON'}
        </button>
      </div>

      {rawMode ? (
        <textarea
          rows={7}
          disabled={!canEdit}
          value={rawJson}
          onChange={(e) => setRawJson(e.target.value)}
          className="input-surface w-full p-2.5 text-xs font-mono"
        />
      ) : (
        <div className="space-y-2.5 text-xs">
          {Object.entries(draft).map(([fieldKey, val]) => {
            if (typeof val === 'boolean') {
              return (
                <label
                  key={fieldKey}
                  className="elevated-surface px-3 py-2 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span>{formatFieldLabel(fieldKey)}</span>
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={val}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [fieldKey]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-indigo-600"
                  />
                </label>
              );
            }
            if (typeof val === 'number') {
              return (
                <label
                  key={fieldKey}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="text-[var(--text-secondary)]">{formatFieldLabel(fieldKey)}</span>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={val}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, [fieldKey]: Number(e.target.value) }))
                    }
                    className="input-surface w-28 px-2.5 py-1.5 text-right text-xs"
                  />
                </label>
              );
            }
            return (
              <label key={fieldKey} className="block space-y-1">
                <span className="text-[var(--text-secondary)]">{formatFieldLabel(fieldKey)}</span>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={String(val ?? '')}
                  onChange={(e) => setDraft((prev) => ({ ...prev, [fieldKey]: e.target.value }))}
                  className="input-surface w-full px-3 py-1.5 text-xs"
                />
              </label>
            );
          })}
        </div>
      )}

      {jsonErr && <p className="text-xs text-rose-400">{jsonErr}</p>}

      {canEdit && (
        <button
          type="button"
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
        >
          <Save className="w-3.5 h-3.5" /> Save {formatFieldLabel(settingKey)}
        </button>
      )}
    </div>
  );
}
