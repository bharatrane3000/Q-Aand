export type RankLevel =
  | 'Bronze Helper'
  | 'Silver Helper'
  | 'Gold Helper'
  | 'Diamond Helper'
  | 'Legend Helper';

export type ContributionTier =
  | 'normal_member'
  | 'experienced_contributor'
  | 'verified_expert';

export interface RankTierDefinition {
  level: RankLevel;
  minPoints: number;
  maxPoints: number | null;
  color: string;
  bgColor: string;
  borderColor: string;
  badgeIcon: string;
  description: string;
}

export const RANK_LEVELS: readonly RankTierDefinition[] = [
  {
    level: 'Bronze Helper',
    minPoints: 0,
    maxPoints: 499,
    color: '#d97706',
    bgColor: 'rgba(217, 119, 6, 0.14)',
    borderColor: 'rgba(217, 119, 6, 0.4)',
    badgeIcon: 'Shield',
    description: 'Starting rank for every new contributor entering the global community.',
  },
  {
    level: 'Silver Helper',
    minPoints: 500,
    maxPoints: 1499,
    color: '#cbd5e1',
    bgColor: 'rgba(148, 163, 184, 0.15)',
    borderColor: 'rgba(203, 213, 225, 0.4)',
    badgeIcon: 'ShieldCheck',
    description: 'Consistent contributor with 500+ points from verified helpful answers.',
  },
  {
    level: 'Gold Helper',
    minPoints: 1500,
    maxPoints: 4999,
    color: '#fbbf24',
    bgColor: 'rgba(251, 191, 36, 0.14)',
    borderColor: 'rgba(251, 191, 36, 0.45)',
    badgeIcon: 'Award',
    description: 'Trusted community solver with 1,500+ reputation points.',
  },
  {
    level: 'Diamond Helper',
    minPoints: 5000,
    maxPoints: 9999,
    color: '#38bdf8',
    bgColor: 'rgba(56, 189, 248, 0.14)',
    borderColor: 'rgba(56, 189, 248, 0.45)',
    badgeIcon: 'Gem',
    description: 'Elite problem solver recognized across categories with 5,000+ points.',
  },
  {
    level: 'Legend Helper',
    minPoints: 10000,
    maxPoints: null,
    color: '#f43f5e',
    bgColor: 'rgba(244, 63, 94, 0.14)',
    borderColor: 'rgba(244, 63, 94, 0.45)',
    badgeIcon: 'Crown',
    description: 'Pinnacle global contributor with 10,000+ lifetime reputation.',
  },
] as const;

export const DEFAULT_REPUTATION_POINTS = {
  answer_submitted: 2,
  upvote_received: 10,
  best_answer_selected: 50,
  helpful_comment: 3,
  verified_helpful_bonus: 15,
  penalty_spam: -50,
  penalty_fake_votes: -100,
  penalty_self_vote: -25,
  penalty_vote_manipulation: -150,
  penalty_duplicate_abuse: -30,
  penalty_malicious: -500,
} as const;

export const CONTRIBUTION_TIER_META: Record<
  ContributionTier,
  { label: string; description: string; color: string }
> = {
  normal_member: {
    label: 'Normal Member',
    description: 'Registered community member asking questions and sharing knowledge.',
    color: '#94a3b8',
  },
  experienced_contributor: {
    label: 'Experienced Contributor',
    description:
      'Earned through sustained helpful community answers (distinct from verified credentials).',
    color: '#818cf8',
  },
  verified_expert: {
    label: 'Verified Expert',
    description:
      'Credentials independently reviewed and approved by platform administrators.',
    color: '#10b981',
  },
};
