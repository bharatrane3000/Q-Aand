import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_ATTACHMENT_BYTES,
  MAX_AVATAR_BYTES,
} from '../constants/brand.js';
import {
  RANK_LEVELS,
  type ContributionTier,
  type RankLevel,
  type RankTierDefinition,
} from '../constants/reputation.js';
import type { LeaderboardEntry, Profile } from '../types/database.js';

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

  if (file.size <= 0 || file.size > maxBytes) {
    return {
      valid: false,
      error: `File "${file.name}" must be under ${Math.round(maxBytes / (1024 * 1024))}MB.`,
    };
  }

  if (mode === 'avatar') {
    const allowed: readonly string[] = ALLOWED_IMAGE_MIME_TYPES;
    if (!allowed.includes(file.type)) {
      return {
        valid: false,
        error: `Avatar type "${file.type || 'unknown'}" is not supported. Use PNG, JPG, WEBP, or GIF.`,
      };
    }
  }

  return { valid: true };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

export const SILVER_CARD_UNLOCK_POINTS = 500;

export type RankIdCardCode = 'BRZ' | 'SLV' | 'GLD' | 'DMD' | 'LGD';
export type RankIdCardCrestVariant = 'shield' | 'crown' | 'diamond' | 'mythic';

export interface UserIdCardTheme {
  unlocked: boolean;
  rank: RankLevel;
  code: RankIdCardCode;
  editionTitle: string;
  framePrimary: string;
  frameSecondary: string;
  frameHighlight: string;
  glowColor: string;
  surfaceTop: string;
  surfaceBottom: string;
  nameplateBg: string;
  crestVariant: RankIdCardCrestVariant;
}

const USER_ID_CARD_THEMES: Record<RankLevel, UserIdCardTheme> = {
  'Bronze Helper': {
    unlocked: false,
    rank: 'Bronze Helper',
    code: 'BRZ',
    editionTitle: 'LOCKED UNTIL SILVER',
    framePrimary: '#94a3b8',
    frameSecondary: '#475569',
    frameHighlight: '#cbd5e1',
    glowColor: 'rgba(148, 163, 184, 0.25)',
    surfaceTop: '#111827',
    surfaceBottom: '#070a12',
    nameplateBg: '#0b1120',
    crestVariant: 'shield',
  },
  'Silver Helper': {
    unlocked: true,
    rank: 'Silver Helper',
    code: 'SLV',
    editionTitle: 'SILVER ELITE',
    framePrimary: '#cbd5e1',
    frameSecondary: '#64748b',
    frameHighlight: '#f8fafc',
    glowColor: 'rgba(203, 213, 225, 0.5)',
    surfaceTop: '#161e2e',
    surfaceBottom: '#070a12',
    nameplateBg: '#0b111d',
    crestVariant: 'shield',
  },
  'Gold Helper': {
    unlocked: true,
    rank: 'Gold Helper',
    code: 'GLD',
    editionTitle: 'GOLD CHAMPION',
    framePrimary: '#f59e0b',
    frameSecondary: '#92400e',
    frameHighlight: '#fef08a',
    glowColor: 'rgba(251, 191, 36, 0.58)',
    surfaceTop: '#241806',
    surfaceBottom: '#090704',
    nameplateBg: '#120d05',
    crestVariant: 'crown',
  },
  'Diamond Helper': {
    unlocked: true,
    rank: 'Diamond Helper',
    code: 'DMD',
    editionTitle: 'DIAMOND APEX',
    framePrimary: '#c084fc',
    frameSecondary: '#7e22ce',
    frameHighlight: '#67e8f9',
    glowColor: 'rgba(192, 132, 252, 0.62)',
    surfaceTop: '#211036',
    surfaceBottom: '#080412',
    nameplateBg: '#130921',
    crestVariant: 'diamond',
  },
  'Legend Helper': {
    unlocked: true,
    rank: 'Legend Helper',
    code: 'LGD',
    editionTitle: 'MYTHIC LEGEND',
    framePrimary: '#fbbf24',
    frameSecondary: '#e11d48',
    frameHighlight: '#fef9c3',
    glowColor: 'rgba(244, 63, 94, 0.62)',
    surfaceTop: '#290a18',
    surfaceBottom: '#08040b',
    nameplateBg: '#190710',
    crestVariant: 'mythic',
  },
};

export function isRankCardUnlocked(rankOrPoints: RankLevel | number): boolean {
  if (typeof rankOrPoints === 'number') {
    return Number.isFinite(rankOrPoints) && rankOrPoints >= SILVER_CARD_UNLOCK_POINTS;
  }
  return rankOrPoints !== 'Bronze Helper';
}

export const STORE_CARD_SKINS: Record<
  string,
  {
    editionSuffix: string;
    framePrimary: string;
    frameSecondary: string;
    frameHighlight: string;
    glowColor: string;
    surfaceTop: string;
    surfaceBottom: string;
    nameplateBg: string;
  }
> = {
  'skin-cyber-neon': {
    editionSuffix: 'CYBER NEON',
    framePrimary: '#22d3ee',
    frameSecondary: '#db2777',
    frameHighlight: '#a5f3fc',
    glowColor: 'rgba(34, 211, 238, 0.6)',
    surfaceTop: '#071a2b',
    surfaceBottom: '#050712',
    nameplateBg: '#091224',
  },
  'skin-emerald-matrix': {
    editionSuffix: 'EMERALD MATRIX',
    framePrimary: '#10b981',
    frameSecondary: '#047857',
    frameHighlight: '#6ee7b7',
    glowColor: 'rgba(16, 185, 129, 0.58)',
    surfaceTop: '#072219',
    surfaceBottom: '#040b08',
    nameplateBg: '#071712',
  },
  'skin-royal-dragon': {
    editionSuffix: 'ROYAL DRAGON',
    framePrimary: '#f43f5e',
    frameSecondary: '#b45309',
    frameHighlight: '#fde047',
    glowColor: 'rgba(244, 63, 94, 0.6)',
    surfaceTop: '#280912',
    surfaceBottom: '#090407',
    nameplateBg: '#19070d',
  },
  'skin-galaxy-holo': {
    editionSuffix: 'GALAXY HOLO',
    framePrimary: '#818cf8',
    frameSecondary: '#c026d3',
    frameHighlight: '#f0abfc',
    glowColor: 'rgba(168, 85, 247, 0.65)',
    surfaceTop: '#1b1038',
    surfaceBottom: '#05030e',
    nameplateBg: '#110826',
  },
};

export function getUserIdCardTheme(
  rank: RankLevel,
  equippedSkinSlug?: string | null
): UserIdCardTheme {
  const base = USER_ID_CARD_THEMES[rank] ?? USER_ID_CARD_THEMES['Bronze Helper'];
  if (!base.unlocked || !equippedSkinSlug) {
    return base;
  }
  const skin = STORE_CARD_SKINS[equippedSkinSlug];
  if (!skin) {
    return base;
  }
  return {
    ...base,
    editionTitle: `${base.code} • ${skin.editionSuffix}`,
    framePrimary: skin.framePrimary,
    frameSecondary: skin.frameSecondary,
    frameHighlight: skin.frameHighlight,
    glowColor: skin.glowColor,
    surfaceTop: skin.surfaceTop,
    surfaceBottom: skin.surfaceBottom,
    nameplateBg: skin.nameplateBg,
  };
}

export function buildCollectorCardSerial(userId: string, rank: RankLevel): string {
  const theme = getUserIdCardTheme(rank);
  const clean = (userId || 'GLOBALQA').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = (clean.slice(0, 6) || '000001').padEnd(6, '0');
  return `GQA-${theme.code}-${suffix}`;
}

export interface RankIdCardData {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  country: string;
  rankLevel: RankLevel;
  contributionTier: ContributionTier;
  reputationPoints: number;
  answersCount: number;
  bestAnswersCount: number;
  helpfulCount?: number;
  memberSinceYear?: string;
  expertHeadline?: string;
  equippedCardSkin?: string | null;
  equippedTitle?: string;
  serialId: string;
  unlocked: boolean;
}

export function buildRankIdCardData(params: {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  country?: string;
  rankLevel: RankLevel;
  contributionTier: ContributionTier;
  reputationPoints: number;
  answersCount: number;
  bestAnswersCount: number;
  helpfulCount?: number;
  createdAt?: string;
  expertHeadline?: string;
  equippedCardSkin?: string | null;
  equippedTitle?: string;
}): RankIdCardData {
  const effectiveRank = isRankCardUnlocked(params.rankLevel)
    ? params.rankLevel
    : params.reputationPoints >= SILVER_CARD_UNLOCK_POINTS
    ? getRankForPoints(params.reputationPoints).level
    : params.rankLevel;

  const year = params.createdAt ? String(new Date(params.createdAt).getFullYear()) : undefined;

  return {
    userId: params.userId,
    username: params.username,
    displayName: params.displayName,
    avatarUrl: params.avatarUrl ?? null,
    country: params.country ?? '',
    rankLevel: effectiveRank,
    contributionTier: params.contributionTier,
    reputationPoints: params.reputationPoints,
    answersCount: params.answersCount,
    bestAnswersCount: params.bestAnswersCount,
    helpfulCount: params.helpfulCount,
    memberSinceYear: year && year !== 'NaN' ? year : undefined,
    expertHeadline: params.expertHeadline,
    equippedCardSkin: params.equippedCardSkin ?? null,
    equippedTitle: params.equippedTitle ?? '',
    serialId: buildCollectorCardSerial(params.userId, effectiveRank),
    unlocked: isRankCardUnlocked(effectiveRank),
  };
}

export function profileToRankCardData(profile: Profile): RankIdCardData {
  return buildRankIdCardData({
    userId: profile.id,
    username: profile.username,
    displayName: profile.display_name,
    avatarUrl: profile.avatar_url,
    country: profile.country,
    rankLevel: profile.rank_level,
    contributionTier: profile.contribution_tier,
    reputationPoints: profile.reputation_points,
    answersCount: profile.answers_count,
    bestAnswersCount: profile.best_answers_count,
    helpfulCount: profile.helpful_contributions_count,
    createdAt: profile.created_at,
    expertHeadline: profile.expert_headline,
    equippedCardSkin: profile.equipped_card_skin ?? null,
    equippedTitle: profile.equipped_title ?? '',
  });
}

export function leaderboardEntryToRankCardData(entry: LeaderboardEntry): RankIdCardData {
  return buildRankIdCardData({
    userId: entry.user_id,
    username: entry.username,
    displayName: entry.display_name,
    avatarUrl: entry.avatar_url,
    country: entry.country,
    rankLevel: entry.rank_level,
    contributionTier: entry.contribution_tier,
    reputationPoints: entry.lifetime_reputation,
    answersCount: entry.answers_count,
    bestAnswersCount: entry.best_answers_count,
  });
}
