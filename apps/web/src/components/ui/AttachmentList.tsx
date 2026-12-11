'use client';

import React, { useEffect, useRef } from 'react';
import { Download, FileArchive, FileText, FolderUp, Loader2, Paperclip, Trash2 } from 'lucide-react';
import { formatFileSize, type AttachmentMeta } from '@globalqa/shared';

function getFormatBadge(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot < 0) return 'FILE';
  const ext = filename.slice(dot + 1).toUpperCase();
  return ext.slice(0, 6) || 'FILE';
}

export function AttachmentList({
  attachments,
  onRemove,
}: {
  attachments: AttachmentMeta[];
  onRemove?: (path: string) => void;
}) {
  if (!attachments || attachments.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {attachments.map((att) => {
        const badge = getFormatBadge(att.name);
        const isArchive = ['ZIP', 'RAR', '7Z', 'TAR', 'GZ', 'APK'].includes(badge);
        return (
          <div
            key={att.path}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs max-w-full"
          >
            <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-bold text-[10px] shrink-0">
              {badge}
            </span>
            {isArchive ? (
              <FileArchive className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            )}
            <a
              href={att.url}
              target="_blank"
              rel="noreferrer"
              download={att.name}
              className="truncate max-w-[200px] hover:text-indigo-400 hover:underline font-medium"
            >
              {att.name}
            </a>
            <span className="text-[11px] text-[var(--text-muted)] shrink-0">
              {formatFileSize(att.size)}
            </span>
            {onRemove ? (
              <button
                type="button"
                onClick={() => onRemove(att.path)}
                aria-label={`Remove ${att.name}`}
                className="text-rose-400 hover:text-rose-300 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ) : (
              <a
                href={att.url}
                target="_blank"
                rel="noreferrer"
                download={att.name}
                aria-label={`Download ${att.name}`}
                className="text-[var(--text-muted)] hover:text-indigo-400 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function AttachmentPickerBar({
  uploading,
  disabled,
  count,
  maxCount = 10,
  onSelectFiles,
  onSelectFolder,
}: {
  uploading: boolean;
  disabled?: boolean;
  count: number;
  maxCount?: number;
  onSelectFiles: (files: File[]) => void;
  onSelectFolder: (files: File[]) => void;
}) {
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  const isLocked = Boolean(disabled) || uploading || count >= maxCount;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <label
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold transition ${
            isLocked ? 'opacity-50 cursor-not-allowed' : 'hover:border-indigo-500/40 cursor-pointer'
          }`}
        >
          {uploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Paperclip className="w-3.5 h-3.5 text-indigo-400" />
          )}
          <span>{uploading ? 'Uploading...' : 'Attach File(s)'}</span>
          <input
            type="file"
            multiple
            disabled={isLocked}
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (list.length > 0) onSelectFiles(list);
            }}
            className="hidden"
          />
        </label>

        <label
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold transition ${
            isLocked ? 'opacity-50 cursor-not-allowed' : 'hover:border-emerald-500/40 cursor-pointer'
          }`}
        >
          <FolderUp className="w-3.5 h-3.5 text-emerald-400" />
          <span>Attach Folder (.zip)</span>
          <input
            ref={folderInputRef}
            type="file"
            multiple
            disabled={isLocked}
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (list.length > 0) onSelectFolder(list);
            }}
            className="hidden"
          />
        </label>

        <span className="text-[11px] text-[var(--text-muted)]">
          All formats: APK, PDF, PPT, Word, Software, ZIP, Images, Folders ({count}/{maxCount}, max 50MB each)
        </span>
      </div>
    </div>
  );
}
