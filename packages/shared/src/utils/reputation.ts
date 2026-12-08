import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_AVATAR_BYTES,
} from '../constants/brand.js';
import { RANK_LEVELS, type RankLevel, type RankTierDefinition } from '../constants/reputation.js';

export function getRankForPoints(points: number): RankTierDefinition {
  const safePoints = Math.max(0, Math.floor(points));
  for (let i = RANK_LEVELS.length - 1; i >= 0; i--) {
    const tier = RANK_LEVELS[i];
    if (tier && safePoints >= tier.minPoints) {
      return tier;
    }
  }
  return RANK_LEVELS[0]!;
}

export function getNextRankProgress(points: number): {
  currentRank: RankTierDefinition;
  nextRank: RankTierDefinition | null;
  pointsToNext: number;
  progressPercent: number;
} {
  const safePoints = Math.max(0, Math.floor(points));
  const currentRank = getRankForPoints(safePoints);
  const currentIdx = RANK_LEVELS.findIndex((r) => r.level === currentRank.level);
  const nextRank = currentIdx < RANK_LEVELS.length - 1 ? RANK_LEVELS[currentIdx + 1]! : null;

  if (!nextRank) {
    return {
      currentRank,
      nextRank: null,
      pointsToNext: 0,
      progressPercent: 100,
    };
  }

  const span = nextRank.minPoints - currentRank.minPoints;
  const gained = safePoints - currentRank.minPoints;
  const progressPercent = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));

  return {
    currentRank,
    nextRank,
    pointsToNext: Math.max(0, nextRank.minPoints - safePoints),
    progressPercent,
  };
}

export function getRankMetaByLevel(level: RankLevel): RankTierDefinition {
  return RANK_LEVELS.find((r) => r.level === level) ?? RANK_LEVELS[0]!;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function buildQuestionSlug(title: string): string {
  const base = slugify(title).slice(0, 72) || 'question';
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base}-${suffix}`;
}

export function validateUploadFile(
  file: { size: number; type: string; name: string },
  mode: 'avatar' | 'attachment'
): { valid: true } | { valid: false; error: string } {
  const maxBytes = mode === 'avatar' ? MAX_AVATAR_BYTES : MAX_ATTACHMENT_BYTES;
  const allowed: readonly string[] =
    mode === 'avatar' ? ALLOWED_IMAGE_MIME_TYPES : ALLOWED_ATTACHMENT_MIME_TYPES;

  if (file.size <= 0 || file.size > maxBytes) {
    return {
      valid: false,
      error: `File "${file.name}" must be under ${Math.round(maxBytes / (1024 * 1024))}MB.`,
    };
  }
  if (!allowed.includes(file.type)) {
    return {
      valid: false,
      error: `File type "${file.type || 'unknown'}" is not supported.`,
    };
  }
  return { valid: true };
}

export function sanitizeDisplayText(input: string): string {
  return input.replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'));
}

export function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatNumberCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
  return String(num);
}
