import type {
  Announcement,
  Badge,
  Category,
  ExpertApplication,
  ReportItem,
  StoreRedemption,
} from '@globalqa/shared';

export type AdminTab =
  | 'overview'
  | 'users'
  | 'content'
  | 'experts'
  | 'reports'
  | 'categories'
  | 'reputation'
  | 'badges'
  | 'store'
  | 'settings';

export interface AdminLogRow {
  id: string;
  action: string;
  target_type: string;
  target_id?: string | null;
  reason: string;
  created_at: string;
  actor?: { username: string; display_name: string } | null;
}

export interface AdminReputationTxRow {
  id: string;
  user_id: string;
  event_type: string;
  points_delta: number;
  balance_after: number;
  reason: string;
  created_at: string;
  user?: { username: string; display_name: string } | null;
}

export interface OverviewData {
  analytics: {
    users: number;
    verifiedExperts?: number;
    questions: number;
    solvedQuestions?: number;
    answers: number;
    pendingReports: number;
    pendingExperts: number;
    pendingAppeals: number;
    activeAnnouncements?: number;
  };
  recentLogs: AdminLogRow[];
  reputationLedger?: AdminReputationTxRow[];
  topCategories?: Array<{
    id: string;
    name: string;
    slug: string;
    color: string;
    question_count: number;
    is_active: boolean;
  }>;
  topContributors?: Array<{
    id: string;
    username: string;
    display_name: string;
    reputation_points: number;
    rank_level: string;
    contribution_tier: string;
  }>;
  runtime?: {
    backendMode: 'local' | 'supabase';
    serviceRoleConfigured?: boolean;
  };
}

export interface AdminUserRow {
  id: string;
  email: string;
  role: 'user' | 'moderator' | 'admin';
  account_status: 'active' | 'suspended' | 'banned' | 'deleted';
  suspension_reason?: string | null;
  suspended_until?: string | null;
  created_at?: string;
  profile?: {
    username: string;
    display_name: string;
    avatar_url?: string | null;
    reputation_points: number;
    coin_balance?: number;
    rank_level: string;
    contribution_tier?: string;
  } | null;
}

export type AdminStoreRedemptionRow = Omit<StoreRedemption, 'user'> & {
  user?: {
    id: string;
    username: string;
    display_name: string;
    rank_level: string;
    reputation_points: number;
    coin_balance: number;
  };
};

export interface AdminAppealRow {
  id: string;
  user_id: string;
  appeal_text: string;
  status: string;
  reviewer_notes?: string | null;
  created_at?: string;
  appellant?: { username: string; display_name?: string } | null;
}

export interface AdminQuestionRow {
  id: string;
  title: string;
  status: 'open' | 'closed' | 'solved' | 'removed';
  is_solved?: boolean;
  answers_count?: number;
  vote_score?: number;
  created_at?: string;
  author?: { username: string } | null;
}

export interface AdminAnswerRow {
  id: string;
  question_id: string;
  body: string;
  is_removed: boolean;
  is_best_answer?: boolean;
  helpful_count?: number;
  vote_score?: number;
  created_at?: string;
  author?: { username: string } | null;
}

export interface AdminCommentRow {
  id: string;
  answer_id: string;
  question_id: string;
  body: string;
  is_removed: boolean;
  is_helpful: boolean;
  created_at: string;
  author?: { username: string } | null;
}

export interface SettingRow {
  key: string;
  value: Record<string, unknown>;
  description: string;
}

export type { Announcement, Badge, Category, ExpertApplication, ReportItem };
