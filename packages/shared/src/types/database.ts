import type { ContributionTier, RankLevel } from '../constants/reputation.js';

export type UserRole = 'user' | 'moderator' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'banned' | 'deleted';
export type QuestionStatus = 'open' | 'closed' | 'solved' | 'removed';
export type VoteTargetType = 'question' | 'answer' | 'comment';

export type NotificationType =
  | 'new_answer'
  | 'new_comment'
  | 'answer_upvote'
  | 'best_answer'
  | 'new_follower'
  | 'rank_upgrade'
  | 'new_badge'
  | 'expert_verification'
  | 'message'
  | 'announcement';

export type ReputationEventType =
  | 'answer_submitted'
  | 'upvote_received'
  | 'upvote_revoked'
  | 'best_answer_selected'
  | 'best_answer_revoked'
  | 'helpful_comment'
  | 'verified_helpful_bonus'
  | 'penalty_spam'
  | 'penalty_fake_votes'
  | 'penalty_self_vote'
  | 'penalty_vote_manipulation'
  | 'penalty_duplicate_abuse'
  | 'penalty_malicious'
  | 'admin_adjustment';

export type ExpertApplicationStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'needs_more_info';

export type ReportTargetType = 'question' | 'answer' | 'comment' | 'user' | 'message';
export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'misinformation'
  | 'vote_manipulation'
  | 'duplicate_abuse'
  | 'inappropriate'
  | 'copyright'
  | 'other';
export type ReportStatus = 'pending' | 'reviewing' | 'resolved_action_taken' | 'dismissed';

export type LeaderboardPeriod = 'all_time' | 'monthly' | 'weekly';
export type LeaderboardScope =
  | 'global'
  | 'category'
  | 'country'
  | 'experts'
  | 'problem_solvers';

export interface AttachmentMeta {
  name: string;
  url: string;
  path: string;
  mimeType: string;
  size: number;
}

export interface CodeSnippet {
  language: string;
  code: string;
  filename?: string;
}

export interface DbUser {
  id: string;
  email: string;
  role: UserRole;
  account_status: AccountStatus;
  email_verified: boolean;
  suspended_until: string | null;
  suspension_reason: string | null;
  last_sign_in_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  country: string;
  preferred_language: string;
  reputation_points: number;
  rank_level: RankLevel;
  contribution_tier: ContributionTier;
  verified_expert_since: string | null;
  expert_headline: string;
  coin_balance?: number;
  equipped_card_skin?: string | null;
  equipped_title?: string;
  profile_banner_theme?: string;
  questions_count: number;
  answers_count: number;
  best_answers_count: number;
  helpful_contributions_count: number;
  followers_count: number;
  following_count: number;
  category_expertise: string[];
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  sort_order: number;
  is_active: boolean;
  question_count: number;
  created_at: string;
  updated_at: string;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  description: string;
  usage_count: number;
  created_at: string;
}

export interface Question {
  id: string;
  author_id: string;
  category_id: string;
  title: string;
  slug: string;
  body: string;
  attachments: AttachmentMeta[];
  status: QuestionStatus;
  is_solved: boolean;
  best_answer_id: string | null;
  views_count: number;
  upvotes_count: number;
  downvotes_count: number;
  vote_score: number;
  answers_count: number;
  saves_count: number;
  language_code: string;
  is_ai_assisted: boolean;
  closed_reason: string | null;
  closed_by: string | null;
  closed_at: string | null;
  solved_at: string | null;
  bounty_coins?: number;
  bounty_expires_at?: string | null;
  bounty_awarded_answer_id?: string | null;
  bounty_awarded_to?: string | null;
  created_at: string;
  updated_at: string;
  // Optional joined fields
  author?: Profile;
  category?: Category;
  tags?: Tag[];
  user_vote?: number;
  is_saved?: boolean;
}

export interface Answer {
  id: string;
  question_id: string;
  author_id: string;
  body: string;
  code_snippets: CodeSnippet[];
  attachments: AttachmentMeta[];
  is_best_answer: boolean;
  is_removed: boolean;
  upvotes_count: number;
  downvotes_count: number;
  vote_score: number;
  helpful_count: number;
  comments_count: number;
  language_code: string;
  is_ai_generated: boolean;
  created_at: string;
  updated_at: string;
  author?: Profile;
  comments?: CommentItem[];
  user_vote?: number;
}

export interface CommentItem {
  id: string;
  answer_id: string;
  question_id: string;
  parent_comment_id: string | null;
  author_id: string;
  body: string;
  upvotes_count: number;
  is_helpful: boolean;
  is_removed: boolean;
  created_at: string;
  updated_at: string;
  author?: Profile;
}

export interface NotificationItem {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  type: NotificationType;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  link: string | null;
  metadata: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  actor?: Profile | null;
}

export interface MessageItem {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  attachments: AttachmentMeta[];
  is_read: boolean;
  read_at: string | null;
  created_at: string;
  sender?: Profile;
  recipient?: Profile;
}

export interface Badge {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  tier: 'bronze' | 'silver' | 'gold' | 'diamond' | 'legend' | 'special';
  criteria_type: string;
  criteria_threshold: number;
  is_active: boolean;
  created_at: string;
}

export interface UserBadge {
  id: string;
  user_id: string;
  badge_id: string;
  award_reason: string;
  awarded_at: string;
  badge?: Badge;
}

export interface ReputationTransaction {
  id: string;
  user_id: string;
  actor_id: string | null;
  event_type: ReputationEventType;
  points_delta: number;
  balance_after: number;
  source_type: string;
  source_id: string | null;
  reason: string;
  created_at: string;
}

export interface ExpertApplication {
  id: string;
  user_id: string;
  category_id: string;
  full_legal_name: string;
  headline: string;
  credentials_summary: string;
  years_experience: number;
  proof_urls: AttachmentMeta[];
  supporting_links: string[];
  status: ExpertApplicationStatus;
  reviewer_id: string | null;
  reviewer_notes: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  applicant?: Profile;
  category?: Category;
}

export interface ReportItem {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  resolved_by: string | null;
  resolution_notes: string | null;
  resolved_at: string | null;
  created_at: string;
  reporter?: Profile;
}

export interface LeaderboardEntry {
  rank_position: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  country: string;
  rank_level: RankLevel;
  contribution_tier: ContributionTier;
  lifetime_reputation: number;
  period_points: number;
  answers_count: number;
  best_answers_count: number;
}

export interface PollOption {
  id: string;
  poll_id: string;
  label: string;
  votes_count: number;
  sort_order: number;
}

export interface Poll {
  id: string;
  author_id: string;
  category_id: string | null;
  question_id: string | null;
  prompt: string;
  closes_at: string | null;
  is_closed: boolean;
  total_votes: number;
  created_at: string;
  options?: PollOption[];
  author?: Profile;
  user_voted_option_id?: string | null;
}

export interface Announcement {
  id: string;
  author_id: string | null;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'success';
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
}

export type StoreItemCategory =
  | 'card_skin'
  | 'profile_title'
  | 'banner_theme'
  | 'certificate'
  | 'coupon'
  | 'merch'
  | 'voucher';

export interface StoreItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: StoreItemCategory;
  price_coins: number;
  min_rank: RankLevel;
  requires_approval: boolean;
  stock_remaining: number | null;
  icon: string;
  metadata: Record<string, unknown>;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type CoinTransactionType =
  | 'earned_reputation'
  | 'upvote_revoked'
  | 'penalty_deduction'
  | 'spend_store'
  | 'bounty_lock'
  | 'bounty_reward'
  | 'bounty_refund'
  | 'admin_grant';

export interface CoinTransaction {
  id: string;
  user_id: string;
  actor_id: string | null;
  tx_type: CoinTransactionType;
  coins_delta: number;
  balance_after: number;
  source_type: string;
  source_id: string | null;
  reason: string;
  created_at: string;
}

export interface UserInventoryItem {
  id: string;
  user_id: string;
  item_id: string;
  purchased_coins: number;
  purchased_at: string;
  item?: StoreItem;
}

export type StoreRedemptionStatus = 'pending' | 'approved' | 'fulfilled' | 'rejected';

export interface StoreRedemption {
  id: string;
  user_id: string;
  item_id: string;
  coins_spent: number;
  status: StoreRedemptionStatus;
  delivery_details: Record<string, unknown>;
  reward_code: string | null;
  reviewer_id: string | null;
  reviewer_notes: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  item?: StoreItem;
  user?: Profile;
}
