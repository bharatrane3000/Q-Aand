-- === 0001_extensions_and_enums.sql ===
-- Migration 0001: Extensions & Enum Types
-- Compatible with Supabase PostgreSQL 15+ and PGlite test harness

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('user', 'moderator', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.account_status AS ENUM ('active', 'suspended', 'banned', 'deleted');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.rank_level AS ENUM (
    'Bronze Helper',
    'Silver Helper',
    'Gold Helper',
    'Diamond Helper',
    'Legend Helper'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.contribution_tier AS ENUM (
    'normal_member',
    'experienced_contributor',
    'verified_expert'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.question_status AS ENUM ('open', 'closed', 'solved', 'removed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.vote_target_type AS ENUM ('question', 'answer', 'comment');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.notification_type AS ENUM (
    'new_answer',
    'new_comment',
    'answer_upvote',
    'best_answer',
    'new_follower',
    'rank_upgrade',
    'new_badge',
    'expert_verification',
    'message',
    'announcement'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.reputation_event_type AS ENUM (
    'answer_submitted',
    'upvote_received',
    'upvote_revoked',
    'best_answer_selected',
    'best_answer_revoked',
    'helpful_comment',
    'verified_helpful_bonus',
    'penalty_spam',
    'penalty_fake_votes',
    'penalty_self_vote',
    'penalty_vote_manipulation',
    'penalty_duplicate_abuse',
    'penalty_malicious',
    'admin_adjustment'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.expert_application_status AS ENUM (
    'pending',
    'under_review',
    'approved',
    'rejected',
    'needs_more_info'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.report_target_type AS ENUM (
    'question',
    'answer',
    'comment',
    'user',
    'message'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.report_reason AS ENUM (
    'spam',
    'harassment',
    'misinformation',
    'vote_manipulation',
    'duplicate_abuse',
    'inappropriate',
    'copyright',
    'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.report_status AS ENUM (
    'pending',
    'reviewing',
    'resolved_action_taken',
    'dismissed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.leaderboard_period_type AS ENUM ('weekly', 'monthly', 'all_time');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.leaderboard_scope_type AS ENUM (
    'global',
    'category',
    'country',
    'experts',
    'problem_solvers'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.appeal_status AS ENUM ('pending', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- === 0002_core_tables.sql ===
-- Migration 0002: Core Tables & Referential Integrity
-- Covers all 20 required tables + supporting community/moderation/settings tables.

-- 1. users (mirrors auth.users account state, role & status)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  role public.user_role NOT NULL DEFAULT 'user',
  account_status public.account_status NOT NULL DEFAULT 'active',
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  suspended_until TIMESTAMPTZ,
  suspension_reason TEXT,
  last_sign_in_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE CHECK (char_length(username) BETWEEN 3 AND 32 AND username ~ '^[a-zA-Z0-9_.-]+$'),
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 80),
  avatar_url TEXT,
  bio TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 1000),
  country TEXT NOT NULL DEFAULT '' CHECK (char_length(country) <= 100),
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (char_length(preferred_language) BETWEEN 2 AND 10),
  reputation_points INTEGER NOT NULL DEFAULT 0 CHECK (reputation_points >= 0),
  rank_level public.rank_level NOT NULL DEFAULT 'Bronze Helper',
  contribution_tier public.contribution_tier NOT NULL DEFAULT 'normal_member',
  verified_expert_since TIMESTAMPTZ,
  expert_headline TEXT NOT NULL DEFAULT '' CHECK (char_length(expert_headline) <= 140),
  questions_count INTEGER NOT NULL DEFAULT 0 CHECK (questions_count >= 0),
  answers_count INTEGER NOT NULL DEFAULT 0 CHECK (answers_count >= 0),
  best_answers_count INTEGER NOT NULL DEFAULT 0 CHECK (best_answers_count >= 0),
  helpful_contributions_count INTEGER NOT NULL DEFAULT 0 CHECK (helpful_contributions_count >= 0),
  followers_count INTEGER NOT NULL DEFAULT 0 CHECK (followers_count >= 0),
  following_count INTEGER NOT NULL DEFAULT 0 CHECK (following_count >= 0),
  category_expertise TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. categories
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 2 AND 60),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  description TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'HelpCircle',
  color TEXT NOT NULL DEFAULT '#6366f1',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  question_count INTEGER NOT NULL DEFAULT 0 CHECK (question_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. questions
CREATE TABLE IF NOT EXISTS public.questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 10 AND 240),
  slug TEXT NOT NULL UNIQUE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 20 AND 30000),
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  status public.question_status NOT NULL DEFAULT 'open',
  is_solved BOOLEAN NOT NULL DEFAULT FALSE,
  best_answer_id UUID,
  views_count INTEGER NOT NULL DEFAULT 0 CHECK (views_count >= 0),
  upvotes_count INTEGER NOT NULL DEFAULT 0 CHECK (upvotes_count >= 0),
  downvotes_count INTEGER NOT NULL DEFAULT 0 CHECK (downvotes_count >= 0),
  vote_score INTEGER NOT NULL DEFAULT 0,
  answers_count INTEGER NOT NULL DEFAULT 0 CHECK (answers_count >= 0),
  saves_count INTEGER NOT NULL DEFAULT 0 CHECK (saves_count >= 0),
  language_code TEXT NOT NULL DEFAULT 'en',
  is_ai_assisted BOOLEAN NOT NULL DEFAULT FALSE,
  closed_reason TEXT,
  closed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ,
  solved_at TIMESTAMPTZ,
  search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(body, '')), 'B')
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. answers
CREATE TABLE IF NOT EXISTS public.answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 10 AND 30000),
  code_snippets JSONB NOT NULL DEFAULT '[]'::jsonb,
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_best_answer BOOLEAN NOT NULL DEFAULT FALSE,
  is_removed BOOLEAN NOT NULL DEFAULT FALSE,
  upvotes_count INTEGER NOT NULL DEFAULT 0 CHECK (upvotes_count >= 0),
  downvotes_count INTEGER NOT NULL DEFAULT 0 CHECK (downvotes_count >= 0),
  vote_score INTEGER NOT NULL DEFAULT 0,
  helpful_count INTEGER NOT NULL DEFAULT 0 CHECK (helpful_count >= 0),
  comments_count INTEGER NOT NULL DEFAULT 0 CHECK (comments_count >= 0),
  language_code TEXT NOT NULL DEFAULT 'en',
  is_ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
  search_vector tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(body, ''))
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.questions
  DROP CONSTRAINT IF EXISTS questions_best_answer_id_fkey;
ALTER TABLE public.questions
  ADD CONSTRAINT questions_best_answer_id_fkey
  FOREIGN KEY (best_answer_id) REFERENCES public.answers(id) ON DELETE SET NULL;

-- 6. comments (supports threaded discussions on answers)
CREATE TABLE IF NOT EXISTS public.comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  answer_id UUID NOT NULL REFERENCES public.answers(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  parent_comment_id UUID REFERENCES public.comments(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 2 AND 2000),
  upvotes_count INTEGER NOT NULL DEFAULT 0 CHECK (upvotes_count >= 0),
  is_helpful BOOLEAN NOT NULL DEFAULT FALSE,
  is_removed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. tags & 8. question_tags
CREATE TABLE IF NOT EXISTS public.tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(name) BETWEEN 2 AND 40),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  description TEXT NOT NULL DEFAULT '',
  usage_count INTEGER NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.question_tags (
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (question_id, tag_id)
);

-- 9. votes
CREATE TABLE IF NOT EXISTS public.votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_type public.vote_target_type NOT NULL,
  target_id UUID NOT NULL,
  value SMALLINT NOT NULL CHECK (value IN (1, -1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT votes_unique_user_target UNIQUE (user_id, target_type, target_id)
);

-- 10. follows
CREATE TABLE IF NOT EXISTS public.follows (
  follower_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CONSTRAINT follows_no_self CHECK (follower_id <> following_id)
);

-- 11. notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  type public.notification_type NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  link TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. messages (1:1 private messaging)
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
  attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  deleted_by_sender BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_by_recipient BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT messages_no_self CHECK (sender_id <> recipient_id)
);

-- 13. badges & 14. user_badges
CREATE TABLE IF NOT EXISTS public.badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'Award',
  color TEXT NOT NULL DEFAULT '#f59e0b',
  tier TEXT NOT NULL DEFAULT 'bronze' CHECK (tier IN ('bronze', 'silver', 'gold', 'diamond', 'legend', 'special')),
  criteria_type TEXT NOT NULL DEFAULT 'manual',
  criteria_threshold INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  badge_id UUID NOT NULL REFERENCES public.badges(id) ON DELETE CASCADE,
  awarded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  award_reason TEXT NOT NULL DEFAULT '',
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT user_badges_unique UNIQUE (user_id, badge_id)
);

-- 15. reputation_transactions (immutable audit trail)
CREATE TABLE IF NOT EXISTS public.reputation_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  event_type public.reputation_event_type NOT NULL,
  points_delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  source_type TEXT NOT NULL,
  source_id UUID,
  dedupe_key TEXT UNIQUE,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. expert_applications
CREATE TABLE IF NOT EXISTS public.expert_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  full_legal_name TEXT NOT NULL CHECK (char_length(full_legal_name) BETWEEN 2 AND 120),
  headline TEXT NOT NULL CHECK (char_length(headline) BETWEEN 5 AND 140),
  credentials_summary TEXT NOT NULL CHECK (char_length(credentials_summary) BETWEEN 20 AND 4000),
  years_experience INTEGER NOT NULL DEFAULT 1 CHECK (years_experience BETWEEN 0 AND 80),
  proof_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  supporting_links TEXT[] NOT NULL DEFAULT '{}',
  status public.expert_application_status NOT NULL DEFAULT 'pending',
  reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. reports
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type public.report_target_type NOT NULL,
  target_id UUID NOT NULL,
  reason public.report_reason NOT NULL,
  details TEXT NOT NULL DEFAULT '' CHECK (char_length(details) <= 2000),
  status public.report_status NOT NULL DEFAULT 'pending',
  resolved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. saved_questions
CREATE TABLE IF NOT EXISTS public.saved_questions (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, question_id)
);

-- 19. moderation_logs
CREATE TABLE IF NOT EXISTS public.moderation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID,
  reason TEXT NOT NULL DEFAULT '',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. leaderboard_snapshots
CREATE TABLE IF NOT EXISTS public.leaderboard_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_type public.leaderboard_period_type NOT NULL,
  period_key TEXT NOT NULL,
  scope_type public.leaderboard_scope_type NOT NULL,
  scope_value TEXT NOT NULL DEFAULT 'all',
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  rank_position INTEGER NOT NULL CHECK (rank_position >= 1),
  points INTEGER NOT NULL DEFAULT 0,
  answers_count INTEGER NOT NULL DEFAULT 0,
  best_answers_count INTEGER NOT NULL DEFAULT 0,
  snapshot_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT leaderboard_snapshots_unique UNIQUE (period_type, period_key, scope_type, scope_value, user_id)
);

-- Supporting tables for full platform functionality
-- 21. helpful_marks (tracks verified helpful bonuses & helpful comments without duplicates)
CREATE TABLE IF NOT EXISTS public.helpful_marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  marker_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('answer', 'comment')),
  target_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT helpful_marks_unique UNIQUE (marker_id, target_type, target_id)
);

-- 22. user_blocks
CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_no_self CHECK (blocker_id <> blocked_id)
);

-- 23. polls, poll_options, poll_votes (community polls)
CREATE TABLE IF NOT EXISTS public.polls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  question_id UUID REFERENCES public.questions(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL CHECK (char_length(prompt) BETWEEN 5 AND 280),
  closes_at TIMESTAMPTZ,
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  total_votes INTEGER NOT NULL DEFAULT 0 CHECK (total_votes >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.poll_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  label TEXT NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  votes_count INTEGER NOT NULL DEFAULT 0 CHECK (votes_count >= 0),
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.poll_votes (
  poll_id UUID NOT NULL REFERENCES public.polls(id) ON DELETE CASCADE,
  option_id UUID NOT NULL REFERENCES public.poll_options(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (poll_id, user_id)
);

-- 24. platform_settings (configurable points, fair-use limits, AI feature flags)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. user_push_tokens (Android Expo push tokens)
CREATE TABLE IF NOT EXISTS public.user_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  expo_push_token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL DEFAULT 'android',
  device_name TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 26. appeals (user suspension & penalty appeals)
CREATE TABLE IF NOT EXISTS public.appeals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  moderation_log_id UUID REFERENCES public.moderation_logs(id) ON DELETE SET NULL,
  appeal_text TEXT NOT NULL CHECK (char_length(appeal_text) BETWEEN 15 AND 3000),
  status public.appeal_status NOT NULL DEFAULT 'pending',
  reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 27. announcements (platform-wide notices by admin)
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 3 AND 160),
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 5 AND 2000),
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'success')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- === 0003_indexes_and_search.sql ===
-- Migration 0003: Indexes, Full-Text Search, Trigram Similarity & Discovery RPCs

-- Profiles & Users
CREATE INDEX IF NOT EXISTS idx_users_role_status ON public.users (role, account_status);
CREATE INDEX IF NOT EXISTS idx_profiles_reputation ON public.profiles (reputation_points DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_rank ON public.profiles (rank_level);
CREATE INDEX IF NOT EXISTS idx_profiles_tier ON public.profiles (contribution_tier);
CREATE INDEX IF NOT EXISTS idx_profiles_country ON public.profiles (country) WHERE country <> '';
CREATE INDEX IF NOT EXISTS idx_profiles_username_trgm ON public.profiles USING gin (username gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_profiles_display_name_trgm ON public.profiles USING gin (display_name gin_trgm_ops);

-- Questions & Answers
CREATE INDEX IF NOT EXISTS idx_questions_author ON public.questions (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_questions_category ON public.questions (category_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_questions_status ON public.questions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_questions_vote_score ON public.questions (vote_score DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_questions_unanswered ON public.questions (created_at DESC) WHERE answers_count = 0 AND status = 'open';
CREATE INDEX IF NOT EXISTS idx_questions_solved ON public.questions (solved_at DESC) WHERE is_solved = TRUE;
CREATE INDEX IF NOT EXISTS idx_questions_search_vector ON public.questions USING gin (search_vector);
CREATE INDEX IF NOT EXISTS idx_questions_title_trgm ON public.questions USING gin (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_answers_question_score ON public.answers (question_id, is_best_answer DESC, vote_score DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_answers_author ON public.answers (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_answers_search_vector ON public.answers USING gin (search_vector);

CREATE INDEX IF NOT EXISTS idx_comments_answer ON public.comments (answer_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_comments_question ON public.comments (question_id, created_at ASC);

-- Tags
CREATE INDEX IF NOT EXISTS idx_tags_usage ON public.tags (usage_count DESC);
CREATE INDEX IF NOT EXISTS idx_question_tags_tag ON public.question_tags (tag_id);

-- Votes, Follows, Saved
CREATE INDEX IF NOT EXISTS idx_votes_target ON public.votes (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_follows_following ON public.follows (following_id);
CREATE INDEX IF NOT EXISTS idx_saved_questions_user ON public.saved_questions (user_id, created_at DESC);

-- Notifications & Messages
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread ON public.notifications (recipient_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_participants ON public.messages (sender_id, recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_recipient_unread ON public.messages (recipient_id, is_read, created_at DESC);

-- Reputation, Leaderboards, Moderation, Reports
CREATE INDEX IF NOT EXISTS idx_rep_tx_user_created ON public.reputation_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rep_tx_created ON public.reputation_transactions (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leaderboard_snapshots_lookup ON public.leaderboard_snapshots (period_type, period_key, scope_type, scope_value, rank_position ASC);
CREATE INDEX IF NOT EXISTS idx_expert_apps_status ON public.expert_applications (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_logs_created ON public.moderation_logs (created_at DESC);

-- RPC: Suggest similar existing questions while typing a title (using pg_trgm + full-text)
CREATE OR REPLACE FUNCTION public.suggest_similar_questions(
  p_title TEXT,
  p_limit INTEGER DEFAULT 5
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  slug TEXT,
  answers_count INTEGER,
  is_solved BOOLEAN,
  vote_score INTEGER,
  similarity_score REAL
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    q.id,
    q.title,
    q.slug,
    q.answers_count,
    q.is_solved,
    q.vote_score,
    GREATEST(
      similarity(lower(q.title), lower(trim(p_title))),
      ts_rank(q.search_vector, plainto_tsquery('english', trim(p_title)))
    )::REAL AS similarity_score
  FROM public.questions q
  WHERE q.status <> 'removed'
    AND length(trim(p_title)) >= 4
    AND (
      similarity(lower(q.title), lower(trim(p_title))) > 0.18
      OR q.search_vector @@ plainto_tsquery('english', trim(p_title))
      OR q.title ILIKE '%' || trim(p_title) || '%'
    )
  ORDER BY similarity_score DESC, q.vote_score DESC, q.created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 15));
$$;


-- === 0004_reputation_and_rank_engine.sql ===
-- Migration 0004: Auth Sync, Automatic Rank Calculation, Reputation Engine, Badges & Counters

-- Helper: updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- Apply updated_at triggers
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users', 'profiles', 'categories', 'questions', 'answers', 'comments',
    'votes', 'expert_applications', 'reports', 'user_push_tokens', 'appeals'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
  END LOOP;
END $$;

-- Helper: Calculate Rank Level strictly from reputation_points
CREATE OR REPLACE FUNCTION public.calculate_rank_level(p_points INTEGER)
RETURNS public.rank_level
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN COALESCE(p_points, 0) >= 10000 THEN 'Legend Helper'::public.rank_level
    WHEN COALESCE(p_points, 0) >= 5000 THEN 'Diamond Helper'::public.rank_level
    WHEN COALESCE(p_points, 0) >= 1500 THEN 'Gold Helper'::public.rank_level
    WHEN COALESCE(p_points, 0) >= 500 THEN 'Silver Helper'::public.rank_level
    ELSE 'Bronze Helper'::public.rank_level
  END;
$$;

-- Helper: Numeric rank order for upgrade detection
CREATE OR REPLACE FUNCTION public.rank_order(p_rank public.rank_level)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_rank
    WHEN 'Bronze Helper' THEN 1
    WHEN 'Silver Helper' THEN 2
    WHEN 'Gold Helper' THEN 3
    WHEN 'Diamond Helper' THEN 4
    WHEN 'Legend Helper' THEN 5
  END;
$$;

-- Helper: Read configurable reputation point amount from platform_settings
CREATE OR REPLACE FUNCTION public.get_reputation_point_setting(p_key TEXT, p_default INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_val INTEGER;
BEGIN
  SELECT (value ->> p_key)::INTEGER
  INTO v_val
  FROM public.platform_settings
  WHERE key = 'reputation_points';

  RETURN COALESCE(v_val, p_default);
EXCEPTION WHEN OTHERS THEN
  RETURN p_default;
END;
$$;

-- Sync new auth.users signup into public.users & public.profiles
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_raw_username TEXT;
  v_clean_username TEXT;
  v_candidate TEXT;
  v_display_name TEXT;
  v_avatar TEXT;
  v_suffix INT := 0;
BEGIN
  v_raw_username := COALESCE(
    NEW.raw_user_meta_data ->> 'username',
    split_part(COALESCE(NEW.email, 'member'), '@', 1)
  );
  v_clean_username := regexp_replace(lower(v_raw_username), '[^a-z0-9_.-]', '', 'g');
  IF length(v_clean_username) < 3 THEN
    v_clean_username := 'member_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;
  v_clean_username := left(v_clean_username, 24);
  v_candidate := v_clean_username;

  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE username = v_candidate) LOOP
    v_suffix := v_suffix + 1;
    v_candidate := left(v_clean_username, 24) || '_' || v_suffix::text;
  END LOOP;

  v_display_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    v_candidate
  );

  v_avatar := NULLIF(trim(COALESCE(
    NEW.raw_user_meta_data ->> 'avatar_url',
    NEW.raw_user_meta_data ->> 'picture',
    ''
  )), '');

  INSERT INTO public.users (id, email, email_verified, last_sign_in_at)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, NEW.id::text || '@users.globalqa.local'),
    (NEW.email_confirmed_at IS NOT NULL),
    NEW.last_sign_in_at
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    email_verified = EXCLUDED.email_verified,
    last_sign_in_at = EXCLUDED.last_sign_in_at;

  INSERT INTO public.profiles (
    id,
    username,
    display_name,
    avatar_url,
    country,
    preferred_language
  )
  VALUES (
    NEW.id,
    v_candidate,
    left(v_display_name, 80),
    v_avatar,
    left(COALESCE(NEW.raw_user_meta_data ->> 'country', ''), 100),
    left(COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'preferred_language', ''), 'en'), 10)
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

CREATE OR REPLACE FUNCTION public.handle_auth_user_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.users
  SET
    email = COALESCE(NEW.email, email),
    email_verified = (NEW.email_confirmed_at IS NOT NULL),
    last_sign_in_at = COALESCE(NEW.last_sign_in_at, last_sign_in_at)
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;
CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF email, email_confirmed_at, last_sign_in_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_auth_user_updated();

-- Helper: Award a badge safely (idempotent) + send notification
CREATE OR REPLACE FUNCTION public.award_badge_if_missing(
  p_user_id UUID,
  p_badge_slug TEXT,
  p_awarded_by UUID DEFAULT NULL,
  p_reason TEXT DEFAULT 'Milestone achieved'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_badge RECORD;
  v_inserted UUID;
BEGIN
  SELECT id, name, description INTO v_badge
  FROM public.badges
  WHERE slug = p_badge_slug AND is_active = TRUE;

  IF v_badge.id IS NULL THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.user_badges (user_id, badge_id, awarded_by, award_reason)
  VALUES (p_user_id, v_badge.id, p_awarded_by, p_reason)
  ON CONFLICT (user_id, badge_id) DO NOTHING
  RETURNING id INTO v_inserted;

  IF v_inserted IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_id, actor_id, type, title, body, entity_type, entity_id, link)
    VALUES (
      p_user_id,
      p_awarded_by,
      'new_badge',
      'New Badge Earned: ' || v_badge.name,
      v_badge.description,
      'badge',
      v_badge.id,
      '/notifications'
    );
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$;

-- Trigger on profiles: auto-update rank_level, promote to experienced_contributor (NEVER verified_expert!), notify on rank upgrade, check point badges
CREATE OR REPLACE FUNCTION public.handle_profile_reputation_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_rank public.rank_level;
BEGIN
  IF NEW.reputation_points < 0 THEN
    NEW.reputation_points := 0;
  END IF;

  v_new_rank := public.calculate_rank_level(NEW.reputation_points);
  NEW.rank_level := v_new_rank;

  -- Experienced Contributor promotion based on community track record (never Verified Expert!)
  IF NEW.contribution_tier = 'normal_member'
     AND (NEW.reputation_points >= 500 OR NEW.best_answers_count >= 5) THEN
    NEW.contribution_tier := 'experienced_contributor';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_reputation_before ON public.profiles;
CREATE TRIGGER trg_profiles_reputation_before
  BEFORE INSERT OR UPDATE OF reputation_points, best_answers_count ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_profile_reputation_sync();

CREATE OR REPLACE FUNCTION public.handle_profile_rank_upgrade_after()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.rank_order(NEW.rank_level) > public.rank_order(OLD.rank_level) THEN
    INSERT INTO public.notifications (recipient_id, type, title, body, entity_type, entity_id, link, metadata)
    VALUES (
      NEW.id,
      'rank_upgrade',
      'Rank Upgrade: ' || NEW.rank_level::text,
      'Congratulations! Your helpful contributions promoted you to ' || NEW.rank_level::text || ' (' || NEW.reputation_points || ' pts).',
      'profile',
      NEW.id,
      '/profile/' || NEW.username,
      jsonb_build_object('old_rank', OLD.rank_level, 'new_rank', NEW.rank_level, 'points', NEW.reputation_points)
    );
  END IF;

  IF NEW.reputation_points >= 500 AND OLD.reputation_points < 500 THEN
    PERFORM public.award_badge_if_missing(NEW.id, 'silver-helper', NULL, 'Reached 500 reputation points');
  END IF;
  IF NEW.reputation_points >= 1500 AND OLD.reputation_points < 1500 THEN
    PERFORM public.award_badge_if_missing(NEW.id, 'gold-helper', NULL, 'Reached 1,500 reputation points');
  END IF;
  IF NEW.reputation_points >= 5000 AND OLD.reputation_points < 5000 THEN
    PERFORM public.award_badge_if_missing(NEW.id, 'diamond-helper', NULL, 'Reached 5,000 reputation points');
  END IF;
  IF NEW.reputation_points >= 10000 AND OLD.reputation_points < 10000 THEN
    PERFORM public.award_badge_if_missing(NEW.id, 'legend-helper', NULL, 'Reached 10,000 reputation points');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_rank_upgrade_after ON public.profiles;
CREATE TRIGGER trg_profiles_rank_upgrade_after
  AFTER UPDATE OF reputation_points, rank_level ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_profile_rank_upgrade_after();

-- Core server-side reputation ledger applier (atomic, locked, auditable)
CREATE OR REPLACE FUNCTION public.apply_reputation_event(
  p_user_id UUID,
  p_actor_id UUID,
  p_event_type public.reputation_event_type,
  p_points_delta INTEGER,
  p_source_type TEXT,
  p_source_id UUID,
  p_dedupe_key TEXT DEFAULT NULL,
  p_reason TEXT DEFAULT ''
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_points INTEGER;
  v_new_points INTEGER;
  v_existing UUID;
BEGIN
  IF p_points_delta = 0 THEN
    SELECT reputation_points INTO v_current_points FROM public.profiles WHERE id = p_user_id;
    RETURN COALESCE(v_current_points, 0);
  END IF;

  IF p_dedupe_key IS NOT NULL THEN
    SELECT id INTO v_existing FROM public.reputation_transactions WHERE dedupe_key = p_dedupe_key;
    IF v_existing IS NOT NULL THEN
      SELECT reputation_points INTO v_current_points FROM public.profiles WHERE id = p_user_id;
      RETURN COALESCE(v_current_points, 0);
    END IF;
  END IF;

  SELECT reputation_points INTO v_current_points
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF v_current_points IS NULL THEN
    RETURN 0;
  END IF;

  v_new_points := GREATEST(0, v_current_points + p_points_delta);

  UPDATE public.profiles
  SET reputation_points = v_new_points
  WHERE id = p_user_id;

  INSERT INTO public.reputation_transactions (
    user_id, actor_id, event_type, points_delta, balance_after,
    source_type, source_id, dedupe_key, reason
  ) VALUES (
    p_user_id, p_actor_id, p_event_type, p_points_delta, v_new_points,
    p_source_type, p_source_id, p_dedupe_key, p_reason
  );

  RETURN v_new_points;
END;
$$;

-- Question counters & fair-use rate limit check
CREATE OR REPLACE FUNCTION public.handle_question_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max_per_hour INTEGER := 10;
  v_recent_count INTEGER;
  v_status public.account_status;
BEGIN
  SELECT account_status INTO v_status FROM public.users WHERE id = NEW.author_id;
  IF v_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Account is not active and cannot post questions';
  END IF;

  SELECT COALESCE((value ->> 'questions_per_hour')::INTEGER, 10)
  INTO v_max_per_hour
  FROM public.platform_settings
  WHERE key = 'rate_limits';

  SELECT COUNT(*) INTO v_recent_count
  FROM public.questions
  WHERE author_id = NEW.author_id
    AND created_at > NOW() - INTERVAL '1 hour';

  IF v_recent_count >= COALESCE(v_max_per_hour, 10) THEN
    RAISE EXCEPTION 'Fair-use rate limit reached. Please wait before posting another question.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_questions_before_insert ON public.questions;
CREATE TRIGGER trg_questions_before_insert
  BEFORE INSERT ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.handle_question_before_insert();

CREATE OR REPLACE FUNCTION public.handle_question_counters()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.profiles SET questions_count = questions_count + 1 WHERE id = NEW.author_id;
    IF NEW.status <> 'removed' THEN
      UPDATE public.categories SET question_count = question_count + 1 WHERE id = NEW.category_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.profiles SET questions_count = GREATEST(0, questions_count - 1) WHERE id = OLD.author_id;
    IF OLD.status <> 'removed' THEN
      UPDATE public.categories SET question_count = GREATEST(0, question_count - 1) WHERE id = OLD.category_id;
    END IF;
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.category_id IS DISTINCT FROM NEW.category_id AND NEW.status <> 'removed' THEN
      UPDATE public.categories SET question_count = GREATEST(0, question_count - 1) WHERE id = OLD.category_id;
      UPDATE public.categories SET question_count = question_count + 1 WHERE id = NEW.category_id;
    END IF;
    IF OLD.status <> 'removed' AND NEW.status = 'removed' THEN
      UPDATE public.categories SET question_count = GREATEST(0, question_count - 1) WHERE id = NEW.category_id;
    ELSIF OLD.status = 'removed' AND NEW.status <> 'removed' THEN
      UPDATE public.categories SET question_count = question_count + 1 WHERE id = NEW.category_id;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_questions_counters ON public.questions;
CREATE TRIGGER trg_questions_counters
  AFTER INSERT OR UPDATE OF category_id, status OR DELETE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.handle_question_counters();

-- Answer insert: award +2 points (anti-duplicate), increment counts, award first-answer badge, notify question owner
CREATE OR REPLACE FUNCTION public.handle_answer_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_q_status public.question_status;
  v_u_status public.account_status;
  v_max_per_hour INTEGER := 30;
  v_recent_count INTEGER;
BEGIN
  SELECT account_status INTO v_u_status FROM public.users WHERE id = NEW.author_id;
  IF v_u_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Account is not active and cannot submit answers';
  END IF;

  SELECT status INTO v_q_status FROM public.questions WHERE id = NEW.question_id;
  IF v_q_status IS NULL OR v_q_status IN ('closed', 'removed') THEN
    RAISE EXCEPTION 'Question is closed or removed and cannot receive answers';
  END IF;

  SELECT COALESCE((value ->> 'answers_per_hour')::INTEGER, 30)
  INTO v_max_per_hour
  FROM public.platform_settings
  WHERE key = 'rate_limits';

  SELECT COUNT(*) INTO v_recent_count
  FROM public.answers
  WHERE author_id = NEW.author_id
    AND created_at > NOW() - INTERVAL '1 hour';

  IF v_recent_count >= COALESCE(v_max_per_hour, 30) THEN
    RAISE EXCEPTION 'Fair-use rate limit reached for submitting answers.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_answers_before_insert ON public.answers;
CREATE TRIGGER trg_answers_before_insert
  BEFORE INSERT ON public.answers
  FOR EACH ROW EXECUTE FUNCTION public.handle_answer_before_insert();

CREATE OR REPLACE FUNCTION public.handle_answer_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_question RECORD;
  v_answer_pts INTEGER;
  v_answers_total INTEGER;
  v_author_name TEXT;
BEGIN
  UPDATE public.questions SET answers_count = answers_count + 1 WHERE id = NEW.question_id;
  UPDATE public.profiles SET answers_count = answers_count + 1 WHERE id = NEW.author_id
  RETURNING answers_count, display_name INTO v_answers_total, v_author_name;

  v_answer_pts := public.get_reputation_point_setting('answer_submitted', 2);

  PERFORM public.apply_reputation_event(
    NEW.author_id,
    NEW.author_id,
    'answer_submitted',
    v_answer_pts,
    'answer',
    NEW.id,
    'answer_submitted:' || NEW.id::text,
    'Submitted an answer'
  );

  IF v_answers_total >= 1 THEN
    PERFORM public.award_badge_if_missing(NEW.author_id, 'first-answer', NULL, 'Submitted your first answer');
  END IF;
  IF v_answers_total >= 25 THEN
    PERFORM public.award_badge_if_missing(NEW.author_id, 'prolific-contributor', NULL, 'Submitted 25 answers');
  END IF;

  SELECT id, author_id, title, slug INTO v_question
  FROM public.questions WHERE id = NEW.question_id;

  IF v_question.author_id IS NOT NULL AND v_question.author_id <> NEW.author_id THEN
    INSERT INTO public.notifications (
      recipient_id, actor_id, type, title, body, entity_type, entity_id, link
    ) VALUES (
      v_question.author_id,
      NEW.author_id,
      'new_answer',
      'New answer to your question',
      COALESCE(v_author_name, 'A community member') || ' answered "' || left(v_question.title, 80) || '"',
      'question',
      v_question.id,
      '/questions/' || v_question.id::text
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_answers_after_insert ON public.answers;
CREATE TRIGGER trg_answers_after_insert
  AFTER INSERT ON public.answers
  FOR EACH ROW EXECUTE FUNCTION public.handle_answer_after_insert();

CREATE OR REPLACE FUNCTION public.handle_answer_after_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.questions
  SET
    answers_count = GREATEST(0, answers_count - 1),
    best_answer_id = CASE WHEN best_answer_id = OLD.id THEN NULL ELSE best_answer_id END,
    is_solved = CASE WHEN best_answer_id = OLD.id THEN FALSE ELSE is_solved END,
    status = CASE WHEN best_answer_id = OLD.id AND status = 'solved' THEN 'open' ELSE status END
  WHERE id = OLD.question_id;

  UPDATE public.profiles
  SET
    answers_count = GREATEST(0, answers_count - 1),
    best_answers_count = CASE WHEN OLD.is_best_answer THEN GREATEST(0, best_answers_count - 1) ELSE best_answers_count END
  WHERE id = OLD.author_id;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_answers_after_delete ON public.answers;
CREATE TRIGGER trg_answers_after_delete
  AFTER DELETE ON public.answers
  FOR EACH ROW EXECUTE FUNCTION public.handle_answer_after_delete();

-- Comments counter & notification trigger
CREATE OR REPLACE FUNCTION public.handle_comment_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ans RECORD;
  v_actor_name TEXT;
BEGIN
  UPDATE public.answers SET comments_count = comments_count + 1 WHERE id = NEW.answer_id;
  SELECT id, author_id, question_id INTO v_ans FROM public.answers WHERE id = NEW.answer_id;
  SELECT display_name INTO v_actor_name FROM public.profiles WHERE id = NEW.author_id;

  IF v_ans.author_id IS NOT NULL AND v_ans.author_id <> NEW.author_id THEN
    INSERT INTO public.notifications (
      recipient_id, actor_id, type, title, body, entity_type, entity_id, link
    ) VALUES (
      v_ans.author_id,
      NEW.author_id,
      'new_comment',
      'New comment on your answer',
      COALESCE(v_actor_name, 'Someone') || ' commented: "' || left(NEW.body, 90) || '"',
      'answer',
      NEW.answer_id,
      '/questions/' || v_ans.question_id::text || '#answer-' || NEW.answer_id::text
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_comments_after_insert ON public.comments;
CREATE TRIGGER trg_comments_after_insert
  AFTER INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.handle_comment_after_insert();

-- Voting validation (strict anti-self-vote) & reputation adjustment
CREATE OR REPLACE FUNCTION public.resolve_vote_target_author(
  p_target_type public.vote_target_type,
  p_target_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_author UUID;
BEGIN
  IF p_target_type = 'question' THEN
    SELECT author_id INTO v_author FROM public.questions WHERE id = p_target_id;
  ELSIF p_target_type = 'answer' THEN
    SELECT author_id INTO v_author FROM public.answers WHERE id = p_target_id;
  ELSIF p_target_type = 'comment' THEN
    SELECT author_id INTO v_author FROM public.comments WHERE id = p_target_id;
  END IF;
  RETURN v_author;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_vote_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_author UUID;
BEGIN
  v_target_author := public.resolve_vote_target_author(NEW.target_type, NEW.target_id);
  IF v_target_author IS NULL THEN
    RAISE EXCEPTION 'Vote target does not exist';
  END IF;

  IF v_target_author = NEW.user_id THEN
    RAISE EXCEPTION 'Self-voting is strictly prohibited';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_votes_before_write ON public.votes;
CREATE TRIGGER trg_votes_before_write
  BEFORE INSERT OR UPDATE ON public.votes
  FOR EACH ROW EXECUTE FUNCTION public.handle_vote_before_write();

CREATE OR REPLACE FUNCTION public.recompute_vote_counts(
  p_target_type public.vote_target_type,
  p_target_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_up INTEGER;
  v_down INTEGER;
BEGIN
  SELECT
    COUNT(*) FILTER (WHERE value = 1),
    COUNT(*) FILTER (WHERE value = -1)
  INTO v_up, v_down
  FROM public.votes
  WHERE target_type = p_target_type AND target_id = p_target_id;

  IF p_target_type = 'question' THEN
    UPDATE public.questions
    SET upvotes_count = v_up, downvotes_count = v_down, vote_score = (v_up - v_down)
    WHERE id = p_target_id;
  ELSIF p_target_type = 'answer' THEN
    UPDATE public.answers
    SET upvotes_count = v_up, downvotes_count = v_down, vote_score = (v_up - v_down)
    WHERE id = p_target_id;
  ELSIF p_target_type = 'comment' THEN
    UPDATE public.comments
    SET upvotes_count = v_up
    WHERE id = p_target_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_vote_after_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_type public.vote_target_type;
  v_target_id UUID;
  v_voter_id UUID;
  v_target_author UUID;
  v_upvote_pts INTEGER;
  v_net_awarded INTEGER;
  v_question_id UUID;
  v_voter_name TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_target_type := OLD.target_type;
    v_target_id := OLD.target_id;
    v_voter_id := OLD.user_id;
  ELSE
    v_target_type := NEW.target_type;
    v_target_id := NEW.target_id;
    v_voter_id := NEW.user_id;
  END IF;

  PERFORM public.recompute_vote_counts(v_target_type, v_target_id);

  -- Upvote reputation applies to answers & questions (comments use helpful_comment +3)
  IF v_target_type IN ('answer', 'question') THEN
    v_target_author := public.resolve_vote_target_author(v_target_type, v_target_id);
    IF v_target_author IS NOT NULL AND v_target_author <> v_voter_id THEN
      v_upvote_pts := public.get_reputation_point_setting('upvote_received', 10);

      SELECT COALESCE(SUM(points_delta), 0) INTO v_net_awarded
      FROM public.reputation_transactions
      WHERE user_id = v_target_author
        AND actor_id = v_voter_id
        AND source_type = v_target_type::text
        AND source_id = v_target_id
        AND event_type IN ('upvote_received', 'upvote_revoked');

      -- Grant +10 if currently upvoted and net is 0
      IF (TG_OP = 'INSERT' AND NEW.value = 1 AND v_net_awarded = 0)
         OR (TG_OP = 'UPDATE' AND NEW.value = 1 AND OLD.value <> 1 AND v_net_awarded = 0) THEN
        PERFORM public.apply_reputation_event(
          v_target_author,
          v_voter_id,
          'upvote_received',
          v_upvote_pts,
          v_target_type::text,
          v_target_id,
          NULL,
          'Received an upvote on ' || v_target_type::text
        );

        IF v_target_type = 'answer' THEN
          SELECT question_id INTO v_question_id FROM public.answers WHERE id = v_target_id;
          SELECT display_name INTO v_voter_name FROM public.profiles WHERE id = v_voter_id;
          INSERT INTO public.notifications (
            recipient_id, actor_id, type, title, body, entity_type, entity_id, link
          ) VALUES (
            v_target_author,
            v_voter_id,
            'answer_upvote',
            'Your answer received an upvote!',
            COALESCE(v_voter_name, 'A member') || ' upvoted your answer (+' || v_upvote_pts || ' reputation)',
            'answer',
            v_target_id,
            '/questions/' || COALESCE(v_question_id::text, '') || '#answer-' || v_target_id::text
          );
        END IF;

      -- Revoke -10 if upvote removed or flipped to downvote and net > 0
      ELSIF (
        (TG_OP = 'DELETE' AND OLD.value = 1)
        OR (TG_OP = 'UPDATE' AND OLD.value = 1 AND NEW.value <> 1)
      ) AND v_net_awarded > 0 THEN
        PERFORM public.apply_reputation_event(
          v_target_author,
          v_voter_id,
          'upvote_revoked',
          -v_net_awarded,
          v_target_type::text,
          v_target_id,
          NULL,
          'Upvote revoked on ' || v_target_type::text
        );
      END IF;
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_votes_after_write ON public.votes;
CREATE TRIGGER trg_votes_after_write
  AFTER INSERT OR UPDATE OR DELETE ON public.votes
  FOR EACH ROW EXECUTE FUNCTION public.handle_vote_after_write();

-- Atomic RPC: Best Answer Selection (by question owner or moderator/admin)
CREATE OR REPLACE FUNCTION public.select_best_answer(
  p_question_id UUID,
  p_answer_id UUID,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_question RECORD;
  v_answer RECORD;
  v_actor_role public.user_role;
  v_prev_answer RECORD;
  v_best_pts INTEGER;
  v_prev_net INTEGER;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Forbidden: actor mismatch with authenticated session';
  END IF;

  SELECT role INTO v_actor_role FROM public.users WHERE id = p_actor_id;
  SELECT id, author_id, best_answer_id, title INTO v_question
  FROM public.questions WHERE id = p_question_id FOR UPDATE;

  IF v_question.id IS NULL THEN
    RAISE EXCEPTION 'Question not found';
  END IF;

  IF v_question.author_id <> p_actor_id AND v_actor_role NOT IN ('moderator', 'admin') THEN
    RAISE EXCEPTION 'Only the question owner or a moderator can select the best answer';
  END IF;

  SELECT id, question_id, author_id, is_removed INTO v_answer
  FROM public.answers WHERE id = p_answer_id AND question_id = p_question_id;

  IF v_answer.id IS NULL OR v_answer.is_removed THEN
    RAISE EXCEPTION 'Answer not found for this question';
  END IF;

  IF v_question.best_answer_id = p_answer_id THEN
    RETURN jsonb_build_object('status', 'already_selected', 'best_answer_id', p_answer_id);
  END IF;

  v_best_pts := public.get_reputation_point_setting('best_answer_selected', 50);

  -- Revoke previous best answer if one existed
  IF v_question.best_answer_id IS NOT NULL THEN
    SELECT id, author_id INTO v_prev_answer FROM public.answers WHERE id = v_question.best_answer_id;
    UPDATE public.answers SET is_best_answer = FALSE WHERE id = v_question.best_answer_id;
    IF v_prev_answer.author_id IS NOT NULL THEN
      UPDATE public.profiles
      SET best_answers_count = GREATEST(0, best_answers_count - 1)
      WHERE id = v_prev_answer.author_id;

      SELECT COALESCE(SUM(points_delta), 0) INTO v_prev_net
      FROM public.reputation_transactions
      WHERE user_id = v_prev_answer.author_id
        AND source_type = 'best_answer'
        AND source_id = v_prev_answer.id
        AND event_type IN ('best_answer_selected', 'best_answer_revoked');

      IF v_prev_net > 0 THEN
        PERFORM public.apply_reputation_event(
          v_prev_answer.author_id,
          p_actor_id,
          'best_answer_revoked',
          -v_prev_net,
          'best_answer',
          v_prev_answer.id,
          NULL,
          'Best answer changed by question owner'
        );
      END IF;
    END IF;
  END IF;

  -- Mark new best answer and solve question
  UPDATE public.answers SET is_best_answer = TRUE WHERE id = p_answer_id;
  UPDATE public.questions
  SET
    best_answer_id = p_answer_id,
    is_solved = TRUE,
    status = CASE WHEN status = 'open' THEN 'solved' ELSE status END,
    solved_at = COALESCE(solved_at, NOW())
  WHERE id = p_question_id;

  -- Award +50 points ONLY when answer author is NOT the question owner (anti-self-farming!)
  IF v_answer.author_id <> v_question.author_id THEN
    UPDATE public.profiles
    SET
      best_answers_count = best_answers_count + 1,
      helpful_contributions_count = helpful_contributions_count + 1
    WHERE id = v_answer.author_id;

    PERFORM public.apply_reputation_event(
      v_answer.author_id,
      p_actor_id,
      'best_answer_selected',
      v_best_pts,
      'best_answer',
      p_answer_id,
      'best_answer_selected:' || p_answer_id::text,
      'Selected as best answer on "' || left(v_question.title, 80) || '"'
    );

    PERFORM public.award_badge_if_missing(v_answer.author_id, 'problem-solver', NULL, 'Received first Best Answer');

    INSERT INTO public.notifications (
      recipient_id, actor_id, type, title, body, entity_type, entity_id, link
    ) VALUES (
      v_answer.author_id,
      p_actor_id,
      'best_answer',
      'Your answer was selected as the Best Answer!',
      'You earned +' || v_best_pts || ' reputation for solving "' || left(v_question.title, 80) || '"',
      'question',
      p_question_id,
      '/questions/' || p_question_id::text || '#answer-' || p_answer_id::text
    );
  END IF;

  RETURN jsonb_build_object('status', 'selected', 'best_answer_id', p_answer_id);
END;
$$;

-- RPC: Mark comment as helpful (+3 points, anti-duplicate, anti-self)
CREATE OR REPLACE FUNCTION public.mark_comment_helpful(
  p_comment_id UUID,
  p_marker_id UUID DEFAULT auth.uid()
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_comment RECORD;
  v_pts INTEGER;
  v_mark_id UUID;
BEGIN
  IF p_marker_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_marker_id THEN
    RAISE EXCEPTION 'Forbidden: marker mismatch with authenticated session';
  END IF;

  SELECT id, author_id, is_removed INTO v_comment FROM public.comments WHERE id = p_comment_id;
  IF v_comment.id IS NULL OR v_comment.is_removed THEN
    RAISE EXCEPTION 'Comment not found';
  END IF;
  IF v_comment.author_id = p_marker_id THEN
    RAISE EXCEPTION 'Cannot mark your own comment as helpful';
  END IF;

  INSERT INTO public.helpful_marks (marker_id, target_type, target_id)
  VALUES (p_marker_id, 'comment', p_comment_id)
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_mark_id;

  IF v_mark_id IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE public.comments SET is_helpful = TRUE WHERE id = p_comment_id;
  UPDATE public.profiles SET helpful_contributions_count = helpful_contributions_count + 1 WHERE id = v_comment.author_id;

  v_pts := public.get_reputation_point_setting('helpful_comment', 3);
  PERFORM public.apply_reputation_event(
    v_comment.author_id,
    p_marker_id,
    'helpful_comment',
    v_pts,
    'comment',
    p_comment_id,
    'helpful_comment:' || p_comment_id::text,
    'Helpful comment recognized'
  );

  RETURN TRUE;
END;
$$;

-- RPC: Verified helpful contribution bonus (+15 points, restricted to experienced contributors / verified experts / mods / admins)
CREATE OR REPLACE FUNCTION public.award_verified_helpful_bonus(
  p_answer_id UUID,
  p_marker_id UUID DEFAULT auth.uid()
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_marker_role public.user_role;
  v_marker_tier public.contribution_tier;
  v_answer RECORD;
  v_pts INTEGER;
  v_mark_id UUID;
BEGIN
  IF p_marker_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_marker_id THEN
    RAISE EXCEPTION 'Forbidden: marker mismatch with authenticated session';
  END IF;

  SELECT u.role, p.contribution_tier
  INTO v_marker_role, v_marker_tier
  FROM public.users u
  JOIN public.profiles p ON p.id = u.id
  WHERE u.id = p_marker_id;

  IF v_marker_role NOT IN ('moderator', 'admin')
     AND v_marker_tier NOT IN ('experienced_contributor', 'verified_expert') THEN
    RAISE EXCEPTION 'Only experienced contributors, verified experts, or moderators can award verified helpful bonuses';
  END IF;

  SELECT id, author_id, is_removed INTO v_answer FROM public.answers WHERE id = p_answer_id;
  IF v_answer.id IS NULL OR v_answer.is_removed THEN
    RAISE EXCEPTION 'Answer not found';
  END IF;
  IF v_answer.author_id = p_marker_id THEN
    RAISE EXCEPTION 'Cannot award verified helpful bonus to yourself';
  END IF;

  INSERT INTO public.helpful_marks (marker_id, target_type, target_id)
  VALUES (p_marker_id, 'answer', p_answer_id)
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_mark_id;

  IF v_mark_id IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE public.answers SET helpful_count = helpful_count + 1 WHERE id = p_answer_id;
  UPDATE public.profiles SET helpful_contributions_count = helpful_contributions_count + 1 WHERE id = v_answer.author_id;

  v_pts := public.get_reputation_point_setting('verified_helpful_bonus', 15);
  PERFORM public.apply_reputation_event(
    v_answer.author_id,
    p_marker_id,
    'verified_helpful_bonus',
    v_pts,
    'answer',
    p_answer_id,
    'verified_helpful_bonus:' || p_answer_id::text,
    'Verified helpful contribution bonus'
  );

  RETURN TRUE;
END;
$$;

-- Follows & Saved Questions counters + follow notification
CREATE OR REPLACE FUNCTION public.handle_follow_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_follower_name TEXT;
  v_follower_username TEXT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.profiles SET following_count = following_count + 1 WHERE id = NEW.follower_id;
    UPDATE public.profiles SET followers_count = followers_count + 1 WHERE id = NEW.following_id;

    SELECT display_name, username INTO v_follower_name, v_follower_username
    FROM public.profiles WHERE id = NEW.follower_id;

    INSERT INTO public.notifications (
      recipient_id, actor_id, type, title, body, entity_type, entity_id, link
    ) VALUES (
      NEW.following_id,
      NEW.follower_id,
      'new_follower',
      'New follower',
      COALESCE(v_follower_name, 'Someone') || ' started following you',
      'profile',
      NEW.follower_id,
      '/profile/' || COALESCE(v_follower_username, '')
    );
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.profiles SET following_count = GREATEST(0, following_count - 1) WHERE id = OLD.follower_id;
    UPDATE public.profiles SET followers_count = GREATEST(0, followers_count - 1) WHERE id = OLD.following_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_follows_changes ON public.follows;
CREATE TRIGGER trg_follows_changes
  AFTER INSERT OR DELETE ON public.follows
  FOR EACH ROW EXECUTE FUNCTION public.handle_follow_changes();

CREATE OR REPLACE FUNCTION public.handle_saved_question_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.questions SET saves_count = saves_count + 1 WHERE id = NEW.question_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.questions SET saves_count = GREATEST(0, saves_count - 1) WHERE id = OLD.question_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_saved_questions_changes ON public.saved_questions;
CREATE TRIGGER trg_saved_questions_changes
  AFTER INSERT OR DELETE ON public.saved_questions
  FOR EACH ROW EXECUTE FUNCTION public.handle_saved_question_changes();

-- Tag usage count trigger
CREATE OR REPLACE FUNCTION public.handle_question_tag_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.tags SET usage_count = usage_count + 1 WHERE id = NEW.tag_id;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.tags SET usage_count = GREATEST(0, usage_count - 1) WHERE id = OLD.tag_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_question_tags_changes ON public.question_tags;
CREATE TRIGGER trg_question_tags_changes
  AFTER INSERT OR DELETE ON public.question_tags
  FOR EACH ROW EXECUTE FUNCTION public.handle_question_tag_changes();


-- === 0005_leaderboards_and_social.sql ===
-- Migration 0005: Leaderboards, Snapshots, Social Polls, Messages & Expert Review RPCs

-- Increment question view count safely
CREATE OR REPLACE FUNCTION public.increment_question_views(p_question_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.questions SET views_count = views_count + 1 WHERE id = p_question_id;
$$;

-- Message insert trigger: enforce block check & create message notification
CREATE OR REPLACE FUNCTION public.handle_message_before_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_status public.account_status;
BEGIN
  SELECT account_status INTO v_sender_status FROM public.users WHERE id = NEW.sender_id;
  IF v_sender_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Account cannot send messages while inactive';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_blocks
    WHERE (blocker_id = NEW.recipient_id AND blocked_id = NEW.sender_id)
       OR (blocker_id = NEW.sender_id AND blocked_id = NEW.recipient_id)
  ) THEN
    RAISE EXCEPTION 'Messaging blocked between these users';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_messages_before_insert ON public.messages;
CREATE TRIGGER trg_messages_before_insert
  BEFORE INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_message_before_insert();

CREATE OR REPLACE FUNCTION public.handle_message_after_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_name TEXT;
BEGIN
  SELECT display_name INTO v_sender_name FROM public.profiles WHERE id = NEW.sender_id;

  INSERT INTO public.notifications (
    recipient_id, actor_id, type, title, body, entity_type, entity_id, link
  ) VALUES (
    NEW.recipient_id,
    NEW.sender_id,
    'message',
    'New message from ' || COALESCE(v_sender_name, 'Member'),
    left(NEW.body, 100),
    'message',
    NEW.id,
    '/messages?with=' || NEW.sender_id::text
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_messages_after_insert ON public.messages;
CREATE TRIGGER trg_messages_after_insert
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.handle_message_after_insert();

-- Poll voting RPC (atomic single-vote per user per poll)
CREATE OR REPLACE FUNCTION public.cast_poll_vote(
  p_poll_id UUID,
  p_option_id UUID,
  p_user_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_poll RECORD;
  v_option RECORD;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Forbidden: voter mismatch with authenticated session';
  END IF;

  SELECT * INTO v_poll FROM public.polls WHERE id = p_poll_id FOR UPDATE;
  IF v_poll.id IS NULL OR v_poll.is_closed OR (v_poll.closes_at IS NOT NULL AND v_poll.closes_at < NOW()) THEN
    RAISE EXCEPTION 'Poll is closed or does not exist';
  END IF;

  SELECT * INTO v_option FROM public.poll_options WHERE id = p_option_id AND poll_id = p_poll_id;
  IF v_option.id IS NULL THEN
    RAISE EXCEPTION 'Invalid poll option';
  END IF;

  IF EXISTS (SELECT 1 FROM public.poll_votes WHERE poll_id = p_poll_id AND user_id = p_user_id) THEN
    RAISE EXCEPTION 'You have already voted in this poll';
  END IF;

  INSERT INTO public.poll_votes (poll_id, option_id, user_id) VALUES (p_poll_id, p_option_id, p_user_id);
  UPDATE public.poll_options SET votes_count = votes_count + 1 WHERE id = p_option_id;
  UPDATE public.polls SET total_votes = total_votes + 1 WHERE id = p_poll_id;

  RETURN jsonb_build_object('status', 'voted', 'poll_id', p_poll_id, 'option_id', p_option_id);
END;
$$;

-- Leaderboard query supporting all 7 leaderboard views:
-- p_period: 'all_time' | 'monthly' | 'weekly'
-- p_scope: 'global' | 'category' | 'country' | 'experts' | 'problem_solvers'
CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_period TEXT DEFAULT 'all_time',
  p_scope TEXT DEFAULT 'global',
  p_scope_value TEXT DEFAULT 'all',
  p_limit INTEGER DEFAULT 50
)
RETURNS TABLE (
  rank_position BIGINT,
  user_id UUID,
  username TEXT,
  display_name TEXT,
  avatar_url TEXT,
  country TEXT,
  rank_level public.rank_level,
  contribution_tier public.contribution_tier,
  lifetime_reputation INTEGER,
  period_points BIGINT,
  answers_count INTEGER,
  best_answers_count INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_since TIMESTAMPTZ := NULL;
BEGIN
  IF p_period = 'weekly' THEN
    v_since := date_trunc('week', NOW());
  ELSIF p_period = 'monthly' THEN
    v_since := date_trunc('month', NOW());
  END IF;

  RETURN QUERY
  WITH period_scores AS (
    SELECT
      rt.user_id,
      GREATEST(0, COALESCE(SUM(rt.points_delta), 0))::BIGINT AS pts
    FROM public.reputation_transactions rt
    WHERE v_since IS NOT NULL AND rt.created_at >= v_since
    GROUP BY rt.user_id
  ),
  category_scores AS (
    SELECT
      a.author_id AS user_id,
      COALESCE(SUM(GREATEST(0, a.vote_score) * 10 + CASE WHEN a.is_best_answer THEN 50 ELSE 2 END), 0)::BIGINT AS pts,
      COUNT(a.id)::INTEGER AS cat_answers,
      COUNT(a.id) FILTER (WHERE a.is_best_answer)::INTEGER AS cat_best
    FROM public.answers a
    JOIN public.questions q ON q.id = a.question_id
    JOIN public.categories c ON c.id = q.category_id
    WHERE p_scope = 'category'
      AND (c.slug = p_scope_value OR c.id::text = p_scope_value)
      AND a.is_removed = FALSE
      AND (v_since IS NULL OR a.created_at >= v_since)
    GROUP BY a.author_id
  )
  SELECT
    ROW_NUMBER() OVER (
      ORDER BY
        CASE
          WHEN p_scope = 'problem_solvers' THEN p.best_answers_count::BIGINT
          WHEN p_scope = 'category' THEN COALESCE(cs.pts, 0)
          WHEN v_since IS NOT NULL THEN COALESCE(ps.pts, 0)
          ELSE p.reputation_points::BIGINT
        END DESC,
        p.best_answers_count DESC,
        p.reputation_points DESC,
        p.created_at ASC
    ) AS rank_position,
    p.id AS user_id,
    p.username,
    p.display_name,
    p.avatar_url,
    p.country,
    p.rank_level,
    p.contribution_tier,
    p.reputation_points AS lifetime_reputation,
    CASE
      WHEN p_scope = 'category' THEN COALESCE(cs.pts, 0)
      WHEN v_since IS NOT NULL THEN COALESCE(ps.pts, 0)
      ELSE p.reputation_points::BIGINT
    END AS period_points,
    CASE WHEN p_scope = 'category' THEN COALESCE(cs.cat_answers, 0) ELSE p.answers_count END AS answers_count,
    CASE WHEN p_scope = 'category' THEN COALESCE(cs.cat_best, 0) ELSE p.best_answers_count END AS best_answers_count
  FROM public.profiles p
  JOIN public.users u ON u.id = p.id
  LEFT JOIN period_scores ps ON ps.user_id = p.id
  LEFT JOIN category_scores cs ON cs.user_id = p.id
  WHERE u.account_status = 'active'
    AND (
      p_scope <> 'country'
      OR lower(p.country) = lower(p_scope_value)
    )
    AND (
      p_scope <> 'experts'
      OR p.contribution_tier = 'verified_expert'
    )
    AND (
      p_scope <> 'category'
      OR cs.user_id IS NOT NULL
    )
    AND (
      p_scope <> 'problem_solvers'
      OR p.best_answers_count > 0
    )
  ORDER BY rank_position ASC
  LIMIT GREATEST(1, LEAST(p_limit, 100));
END;
$$;

-- Snapshot generator for monthly/weekly/all_time periods
CREATE OR REPLACE FUNCTION public.refresh_leaderboard_snapshots(
  p_period TEXT DEFAULT 'weekly'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_period_type public.leaderboard_period_type := p_period::public.leaderboard_period_type;
  v_period_key TEXT;
  v_inserted INTEGER := 0;
BEGIN
  IF v_period_type = 'weekly' THEN
    v_period_key := to_char(NOW() AT TIME ZONE 'UTC', 'IYYY-"W"IW');
  ELSIF v_period_type = 'monthly' THEN
    v_period_key := to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
  ELSE
    v_period_key := 'all_time';
  END IF;

  INSERT INTO public.leaderboard_snapshots (
    period_type, period_key, scope_type, scope_value, user_id,
    rank_position, points, answers_count, best_answers_count, snapshot_at
  )
  SELECT
    v_period_type,
    v_period_key,
    'global'::public.leaderboard_scope_type,
    'all',
    lb.user_id,
    lb.rank_position::INTEGER,
    lb.period_points::INTEGER,
    lb.answers_count,
    lb.best_answers_count,
    NOW()
  FROM public.get_leaderboard(p_period, 'global', 'all', 100) lb
  ON CONFLICT (period_type, period_key, scope_type, scope_value, user_id) DO UPDATE SET
    rank_position = EXCLUDED.rank_position,
    points = EXCLUDED.points,
    answers_count = EXCLUDED.answers_count,
    best_answers_count = EXCLUDED.best_answers_count,
    snapshot_at = EXCLUDED.snapshot_at;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

-- Admin/Mod RPC: Review Expert Application (the ONLY path to Verified Expert!)
CREATE OR REPLACE FUNCTION public.review_expert_application(
  p_application_id UUID,
  p_decision public.expert_application_status,
  p_notes TEXT DEFAULT '',
  p_reviewer_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reviewer_role public.user_role;
  v_app RECORD;
  v_cat_name TEXT;
BEGIN
  IF p_reviewer_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_reviewer_id THEN
    RAISE EXCEPTION 'Forbidden: reviewer mismatch with authenticated session';
  END IF;

  SELECT role INTO v_reviewer_role FROM public.users WHERE id = p_reviewer_id;
  IF v_reviewer_role NOT IN ('admin', 'moderator') THEN
    RAISE EXCEPTION 'Only administrators or moderators can review expert verification applications';
  END IF;

  SELECT * INTO v_app FROM public.expert_applications WHERE id = p_application_id FOR UPDATE;
  IF v_app.id IS NULL THEN
    RAISE EXCEPTION 'Expert application not found';
  END IF;

  UPDATE public.expert_applications
  SET
    status = p_decision,
    reviewer_id = p_reviewer_id,
    reviewer_notes = p_notes,
    reviewed_at = NOW()
  WHERE id = p_application_id;

  SELECT name INTO v_cat_name FROM public.categories WHERE id = v_app.category_id;

  IF p_decision = 'approved' THEN
    UPDATE public.profiles
    SET
      contribution_tier = 'verified_expert',
      verified_expert_since = COALESCE(verified_expert_since, NOW()),
      expert_headline = v_app.headline,
      category_expertise = CASE
        WHEN v_cat_name IS NOT NULL AND NOT (v_cat_name = ANY(category_expertise))
        THEN array_append(category_expertise, v_cat_name)
        ELSE category_expertise
      END
    WHERE id = v_app.user_id;

    PERFORM public.award_badge_if_missing(
      v_app.user_id,
      'verified-expert-badge',
      p_reviewer_id,
      'Verified Expert approved in ' || COALESCE(v_cat_name, 'community domain')
    );

    INSERT INTO public.notifications (
      recipient_id, actor_id, type, title, body, entity_type, entity_id, link
    ) VALUES (
      v_app.user_id,
      p_reviewer_id,
      'expert_verification',
      'Expert Verification Approved!',
      'You are now a Verified Expert (' || v_app.headline || ').',
      'expert_application',
      p_application_id,
      '/experts'
    );
  ELSE
    INSERT INTO public.notifications (
      recipient_id, actor_id, type, title, body, entity_type, entity_id, link
    ) VALUES (
      v_app.user_id,
      p_reviewer_id,
      'expert_verification',
      'Expert Application Update: ' || replace(p_decision::text, '_', ' '),
      COALESCE(NULLIF(p_notes, ''), 'Your application status was updated by a reviewer.'),
      'expert_application',
      p_application_id,
      '/settings?tab=expert'
    );
  END IF;

  INSERT INTO public.moderation_logs (actor_id, action, target_type, target_id, reason, metadata)
  VALUES (
    p_reviewer_id,
    'expert_application_' || p_decision::text,
    'expert_application',
    p_application_id,
    COALESCE(p_notes, ''),
    jsonb_build_object('applicant_id', v_app.user_id, 'category_id', v_app.category_id)
  );

  RETURN jsonb_build_object('status', p_decision, 'application_id', p_application_id);
END;
$$;


-- === 0006_rls_policies.sql ===
-- Migration 0006: Row Level Security (RLS) & Server-Side Column Protection

-- Helper functions for RLS policies
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT role FROM public.users WHERE id = auth.uid()),
    'user'::public.user_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() IN ('moderator', 'admin');
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_user_role() = 'admin';
$$;

-- Trigger: Prevent non-privileged clients from directly modifying reputation, rank, tier, or counters on profiles
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND pg_trigger_depth() < 2 AND NOT public.is_admin() THEN
    NEW.reputation_points := OLD.reputation_points;
    NEW.rank_level := OLD.rank_level;
    NEW.contribution_tier := OLD.contribution_tier;
    NEW.verified_expert_since := OLD.verified_expert_since;
    NEW.questions_count := OLD.questions_count;
    NEW.answers_count := OLD.answers_count;
    NEW.best_answers_count := OLD.best_answers_count;
    NEW.helpful_contributions_count := OLD.helpful_contributions_count;
    NEW.followers_count := OLD.followers_count;
    NEW.following_count := OLD.following_count;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- Enable RLS on ALL tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reputation_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expert_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.helpful_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appeals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- users policies (email hidden from other non-staff users)
CREATE POLICY users_select_self_or_staff ON public.users
  FOR SELECT USING (id = auth.uid() OR public.is_staff());
CREATE POLICY users_update_admin ON public.users
  FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());

-- profiles policies
CREATE POLICY profiles_select_public ON public.profiles
  FOR SELECT USING (TRUE);
CREATE POLICY profiles_update_owner_or_admin ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- categories policies
CREATE POLICY categories_select_public ON public.categories
  FOR SELECT USING (TRUE);
CREATE POLICY categories_manage_admin ON public.categories
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- questions policies
CREATE POLICY questions_select_public ON public.questions
  FOR SELECT USING (status <> 'removed' OR author_id = auth.uid() OR public.is_staff());
CREATE POLICY questions_insert_auth ON public.questions
  FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY questions_update_owner_or_staff ON public.questions
  FOR UPDATE USING (author_id = auth.uid() OR public.is_staff())
  WITH CHECK (author_id = auth.uid() OR public.is_staff());
CREATE POLICY questions_delete_owner_or_staff ON public.questions
  FOR DELETE USING (author_id = auth.uid() OR public.is_staff());

-- answers policies
CREATE POLICY answers_select_public ON public.answers
  FOR SELECT USING (is_removed = FALSE OR author_id = auth.uid() OR public.is_staff());
CREATE POLICY answers_insert_auth ON public.answers
  FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY answers_update_owner_or_staff ON public.answers
  FOR UPDATE USING (author_id = auth.uid() OR public.is_staff())
  WITH CHECK (author_id = auth.uid() OR public.is_staff());
CREATE POLICY answers_delete_owner_or_staff ON public.answers
  FOR DELETE USING (author_id = auth.uid() OR public.is_staff());

-- comments policies
CREATE POLICY comments_select_public ON public.comments
  FOR SELECT USING (is_removed = FALSE OR author_id = auth.uid() OR public.is_staff());
CREATE POLICY comments_insert_auth ON public.comments
  FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY comments_update_owner_or_staff ON public.comments
  FOR UPDATE USING (author_id = auth.uid() OR public.is_staff())
  WITH CHECK (author_id = auth.uid() OR public.is_staff());
CREATE POLICY comments_delete_owner_or_staff ON public.comments
  FOR DELETE USING (author_id = auth.uid() OR public.is_staff());

-- tags & question_tags
CREATE POLICY tags_select_public ON public.tags FOR SELECT USING (TRUE);
CREATE POLICY tags_insert_auth ON public.tags FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
CREATE POLICY tags_manage_staff ON public.tags FOR UPDATE USING (public.is_staff());
CREATE POLICY tags_delete_staff ON public.tags FOR DELETE USING (public.is_staff());

CREATE POLICY question_tags_select_public ON public.question_tags FOR SELECT USING (TRUE);
CREATE POLICY question_tags_write_owner ON public.question_tags
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.questions q WHERE q.id = question_id AND (q.author_id = auth.uid() OR public.is_staff()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.questions q WHERE q.id = question_id AND (q.author_id = auth.uid() OR public.is_staff()))
  );

-- votes policies
CREATE POLICY votes_select_public ON public.votes FOR SELECT USING (TRUE);
CREATE POLICY votes_insert_own ON public.votes FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY votes_update_own ON public.votes FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY votes_delete_own ON public.votes FOR DELETE USING (auth.uid() = user_id);

-- follows & saved_questions & user_blocks
CREATE POLICY follows_select_public ON public.follows FOR SELECT USING (TRUE);
CREATE POLICY follows_manage_own ON public.follows
  FOR ALL USING (auth.uid() = follower_id) WITH CHECK (auth.uid() = follower_id);

CREATE POLICY saved_questions_select_own ON public.saved_questions
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY saved_questions_manage_own ON public.saved_questions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY user_blocks_manage_own ON public.user_blocks
  FOR ALL USING (auth.uid() = blocker_id) WITH CHECK (auth.uid() = blocker_id);

-- notifications (private to recipient)
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT USING (auth.uid() = recipient_id);
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE USING (auth.uid() = recipient_id) WITH CHECK (auth.uid() = recipient_id);

-- messages (strictly private between sender & recipient)
CREATE POLICY messages_select_participant ON public.messages
  FOR SELECT USING (
    (auth.uid() = sender_id AND deleted_by_sender = FALSE)
    OR (auth.uid() = recipient_id AND deleted_by_recipient = FALSE)
  );
CREATE POLICY messages_insert_sender ON public.messages
  FOR INSERT WITH CHECK (auth.uid() = sender_id);
CREATE POLICY messages_update_participant ON public.messages
  FOR UPDATE USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

-- badges & user_badges
CREATE POLICY badges_select_public ON public.badges FOR SELECT USING (TRUE);
CREATE POLICY badges_manage_admin ON public.badges FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY user_badges_select_public ON public.user_badges FOR SELECT USING (TRUE);
CREATE POLICY user_badges_manage_admin ON public.user_badges FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- reputation_transactions (auditable read; NO direct client writes!)
CREATE POLICY rep_tx_select_public ON public.reputation_transactions
  FOR SELECT USING (TRUE);

-- expert_applications
CREATE POLICY expert_apps_select_owner_or_staff ON public.expert_applications
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());
CREATE POLICY expert_apps_insert_owner ON public.expert_applications
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY expert_apps_update_staff ON public.expert_applications
  FOR UPDATE USING (public.is_staff()) WITH CHECK (public.is_staff());

-- reports & appeals
CREATE POLICY reports_select_owner_or_staff ON public.reports
  FOR SELECT USING (reporter_id = auth.uid() OR public.is_staff());
CREATE POLICY reports_insert_auth ON public.reports
  FOR INSERT WITH CHECK (reporter_id = auth.uid());
CREATE POLICY reports_update_staff ON public.reports
  FOR UPDATE USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY appeals_select_owner_or_staff ON public.appeals
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());
CREATE POLICY appeals_insert_owner ON public.appeals
  FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY appeals_update_staff ON public.appeals
  FOR UPDATE USING (public.is_staff()) WITH CHECK (public.is_staff());

-- moderation_logs (staff read, append-only via server/RPC)
CREATE POLICY moderation_logs_select_staff ON public.moderation_logs
  FOR SELECT USING (public.is_staff());
CREATE POLICY moderation_logs_insert_staff ON public.moderation_logs
  FOR INSERT WITH CHECK (public.is_staff());

-- leaderboard_snapshots & helpful_marks
CREATE POLICY leaderboard_snapshots_select_public ON public.leaderboard_snapshots
  FOR SELECT USING (TRUE);
CREATE POLICY helpful_marks_select_public ON public.helpful_marks
  FOR SELECT USING (TRUE);

-- polls, poll_options, poll_votes
CREATE POLICY polls_select_public ON public.polls FOR SELECT USING (TRUE);
CREATE POLICY polls_insert_auth ON public.polls FOR INSERT WITH CHECK (auth.uid() = author_id);
CREATE POLICY polls_update_owner_or_staff ON public.polls FOR UPDATE USING (auth.uid() = author_id OR public.is_staff());

CREATE POLICY poll_options_select_public ON public.poll_options FOR SELECT USING (TRUE);
CREATE POLICY poll_options_insert_owner ON public.poll_options
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.polls p WHERE p.id = poll_id AND p.author_id = auth.uid())
  );

CREATE POLICY poll_votes_select_public ON public.poll_votes FOR SELECT USING (TRUE);
CREATE POLICY poll_votes_insert_own ON public.poll_votes FOR INSERT WITH CHECK (auth.uid() = user_id);

-- platform_settings, user_push_tokens, announcements
CREATE POLICY platform_settings_select_public ON public.platform_settings FOR SELECT USING (TRUE);
CREATE POLICY platform_settings_manage_admin ON public.platform_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY user_push_tokens_manage_own ON public.user_push_tokens
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY announcements_select_public ON public.announcements FOR SELECT USING (TRUE);
CREATE POLICY announcements_manage_staff ON public.announcements
  FOR ALL USING (public.is_staff()) WITH CHECK (public.is_staff());

-- Lock down internal SECURITY DEFINER reputation & snapshot mutators so clients cannot invoke them via PostgREST RPC
REVOKE ALL ON FUNCTION public.apply_reputation_event(UUID, UUID, public.reputation_event_type, INTEGER, TEXT, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.award_badge_if_missing(UUID, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_leaderboard_snapshots(TEXT) FROM PUBLIC, anon, authenticated;


-- === 0007_storage_buckets.sql ===
-- Migration 0007: Supabase Storage Buckets & Access Policies
-- Guarded cleanly so it executes on Supabase Storage and safely skips if storage schema is absent in isolated unit tests.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES
      ('avatars', 'avatars', TRUE, 2097152, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
      ('question-attachments', 'question-attachments', TRUE, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'text/markdown']),
      ('answer-attachments', 'answer-attachments', TRUE, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'text/plain', 'text/markdown']),
      ('expert-credentials', 'expert-credentials', FALSE, 10485760, ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
    ON CONFLICT (id) DO UPDATE SET
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'objects') THEN
    DROP POLICY IF EXISTS storage_public_read_media ON storage.objects;
    CREATE POLICY storage_public_read_media ON storage.objects
      FOR SELECT USING (bucket_id IN ('avatars', 'question-attachments', 'answer-attachments'));

    DROP POLICY IF EXISTS storage_auth_upload_media ON storage.objects;
    CREATE POLICY storage_auth_upload_media ON storage.objects
      FOR INSERT WITH CHECK (
        auth.uid() IS NOT NULL
        AND bucket_id IN ('avatars', 'question-attachments', 'answer-attachments', 'expert-credentials')
        AND (storage.foldername(name))[1] = auth.uid()::text
      );

    DROP POLICY IF EXISTS storage_owner_update_media ON storage.objects;
    CREATE POLICY storage_owner_update_media ON storage.objects
      FOR UPDATE USING (
        auth.uid() IS NOT NULL
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_staff()
        )
      )
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_staff()
        )
      );

    DROP POLICY IF EXISTS storage_owner_delete_media ON storage.objects;
    CREATE POLICY storage_owner_delete_media ON storage.objects
      FOR DELETE USING (
        auth.uid() IS NOT NULL
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_staff()
        )
      );

    DROP POLICY IF EXISTS storage_credentials_owner_or_staff ON storage.objects;
    CREATE POLICY storage_credentials_owner_or_staff ON storage.objects
      FOR SELECT USING (
        bucket_id = 'expert-credentials'
        AND (
          (storage.foldername(name))[1] = auth.uid()::text
          OR public.is_staff()
        )
      );
  END IF;
END $$;


-- === 0008_seed_defaults.sql ===
-- Migration 0008: Default Categories, Badges & Configurable Platform Settings

-- 15 Core Global Categories
INSERT INTO public.categories (name, slug, description, icon, color, sort_order) VALUES
  ('Technology', 'technology', 'Hardware, cloud systems, consumer tech, gadgets, and emerging innovations.', 'Cpu', '#38bdf8', 1),
  ('Programming', 'programming', 'Software engineering, algorithms, web/mobile frameworks, debugging, and databases.', 'Code2', '#6366f1', 2),
  ('Gaming', 'gaming', 'PC & console gaming, game design, esports, optimization, and troubleshooting.', 'Gamepad2', '#a855f7', 3),
  ('Education', 'education', 'Study techniques, academic subjects, exams, scholarships, and lifelong learning.', 'GraduationCap', '#22c55e', 4),
  ('Science', 'science', 'Physics, chemistry, biology, astronomy, earth sciences, and research.', 'Atom', '#06b6d4', 5),
  ('Business', 'business', 'Entrepreneurship, management, strategy, marketing, and operations.', 'Briefcase', '#f97316', 6),
  ('Health', 'health', 'Wellness, nutrition, fitness, mental health, and medical information.', 'HeartPulse', '#ef4444', 7),
  ('Finance', 'finance', 'Personal finance, investing, taxes, budgeting, and global markets.', 'Landmark', '#10b981', 8),
  ('Engineering', 'engineering', 'Mechanical, civil, electrical, aerospace, and industrial engineering.', 'Wrench', '#eab308', 9),
  ('Art and Design', 'art-and-design', 'UI/UX, graphic design, illustration, photography, architecture, and creativity.', 'Palette', '#ec4899', 10),
  ('Environment', 'environment', 'Climate science, sustainability, renewable energy, conservation, and ecology.', 'Leaf', '#16a34a', 11),
  ('Law', 'law', 'Legal concepts, contracts, intellectual property, rights, and compliance.', 'Scale', '#64748b', 12),
  ('Career', 'career', 'Resumes, interviews, career transitions, leadership, and workplace growth.', 'TrendingUp', '#8b5cf6', 13),
  ('Sports', 'sports', 'Athletics, training, coaching, rules, sports analytics, and global competitions.', 'Trophy', '#f59e0b', 14),
  ('General Questions', 'general-questions', 'Everyday curiosity, culture, travel, productivity, and open-world topics.', 'Globe', '#94a3b8', 15)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  color = EXCLUDED.color,
  sort_order = EXCLUDED.sort_order;

-- Default Badges
INSERT INTO public.badges (slug, name, description, icon, color, tier, criteria_type, criteria_threshold) VALUES
  ('first-answer', 'First Light', 'Submitted your very first helpful answer to the community.', 'Sparkles', '#38bdf8', 'bronze', 'answers_count', 1),
  ('problem-solver', 'Problem Solver', 'Earned your first Best Answer selection from a question author.', 'CheckCircle2', '#22c55e', 'bronze', 'best_answers_count', 1),
  ('prolific-contributor', 'Prolific Contributor', 'Submitted 25 answers helping people around the world.', 'MessageSquarePlus', '#818cf8', 'silver', 'answers_count', 25),
  ('silver-helper', 'Silver Helper', 'Reached 500 reputation points through genuine contributions.', 'Shield', '#cbd5e1', 'silver', 'reputation_points', 500),
  ('gold-helper', 'Gold Helper', 'Reached 1,500 reputation points and earned Gold status.', 'Award', '#fbbf24', 'gold', 'reputation_points', 1500),
  ('diamond-helper', 'Diamond Helper', 'Reached 5,000 reputation points as a pillar of knowledge.', 'Gem', '#38bdf8', 'diamond', 'reputation_points', 5000),
  ('legend-helper', 'Legend Helper', 'Reached 10,000+ reputation points among the global elite.', 'Crown', '#f43f5e', 'legend', 'reputation_points', 10000),
  ('verified-expert-badge', 'Verified Expert', 'Credentials independently reviewed and verified by platform moderators.', 'BadgeCheck', '#10b981', 'special', 'manual', 0),
  ('community-pillar', 'Community Pillar', 'Recognized by administrators for extraordinary stewardship.', 'HeartHandshake', '#ec4899', 'special', 'manual', 0)
ON CONFLICT (slug) DO NOTHING;

-- Default Platform Settings (configurable from Admin Dashboard)
INSERT INTO public.platform_settings (key, value, description) VALUES
  (
    'reputation_points',
    '{
      "answer_submitted": 2,
      "upvote_received": 10,
      "best_answer_selected": 50,
      "helpful_comment": 3,
      "verified_helpful_bonus": 15,
      "penalty_spam": -50,
      "penalty_fake_votes": -100,
      "penalty_self_vote": -25,
      "penalty_vote_manipulation": -150,
      "penalty_duplicate_abuse": -30,
      "penalty_malicious": -500
    }'::jsonb,
    'Configurable reputation point awards and moderation penalties.'
  ),
  (
    'rate_limits',
    '{
      "questions_per_hour": 10,
      "answers_per_hour": 30,
      "comments_per_hour": 60,
      "messages_per_minute": 20
    }'::jsonb,
    'Fair-use anti-spam limits enforced on the server.'
  ),
  (
    'ai_features',
    '{
      "enabled": true,
      "improve_question": true,
      "suggest_tags": true,
      "duplicate_detection": true,
      "summarize_discussion": true,
      "translation_assist": true
    }'::jsonb,
    'Optional AI assistance module toggles. AI output is always labeled and never shown as verified human expertise.'
  ),
  (
    'platform_info',
    '{
      "name": "GlobalQA",
      "tagline": "One World. Unlimited Questions. Unlimited Answers.",
      "maintenance_mode": false,
      "require_email_verification": true
    }'::jsonb,
    'Global platform identity and operational flags.'
  )
ON CONFLICT (key) DO NOTHING;

-- Optional Realtime publication setup for Supabase
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.answers;
    EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.questions;
    EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;

-- 0009_security_advisor_hardening.sql
-- Locks function search_path and revokes unnecessary PostgREST RPC execute
-- grants on trigger functions and internal/authenticated-only SECURITY DEFINER helpers.

ALTER FUNCTION public.calculate_rank_level(integer) SET search_path = public;
ALTER FUNCTION public.get_reputation_point_setting(text, integer) SET search_path = public;
ALTER FUNCTION public.protect_profile_privileged_columns() SET search_path = public;
ALTER FUNCTION public.rank_order(public.rank_level) SET search_path = public;
ALTER FUNCTION public.resolve_vote_target_author(public.vote_target_type, uuid) SET search_path = public;
ALTER FUNCTION public.set_updated_at() SET search_path = public;
ALTER FUNCTION public.suggest_similar_questions(text, integer) SET search_path = public;

REVOKE ALL ON FUNCTION public.handle_answer_after_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_answer_after_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_answer_before_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_auth_user_updated() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_comment_after_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_follow_changes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_message_after_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_message_before_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_profile_rank_upgrade_after() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_profile_reputation_sync() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_question_before_insert() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_question_counters() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_question_tag_changes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_saved_question_changes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_vote_after_write() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_vote_before_write() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recompute_vote_counts(public.vote_target_type, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_expert_application(uuid, public.expert_application_status, text, uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.select_best_answer(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.select_best_answer(uuid, uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_comment_helpful(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_comment_helpful(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.award_verified_helpful_bonus(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_verified_helpful_bonus(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.cast_poll_vote(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_poll_vote(uuid, uuid, uuid) TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.apply_reputation_event(uuid, uuid, public.reputation_event_type, integer, text, uuid, text, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.award_badge_if_missing(uuid, text, uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.refresh_leaderboard_snapshots(text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.review_expert_application(uuid, public.expert_application_status, text, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.select_best_answer(uuid, uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.mark_comment_helpful(uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.award_verified_helpful_bonus(uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.cast_poll_vote(uuid, uuid, uuid) TO service_role;
  END IF;
END $$;


-- 0010_expand_attachment_formats.sql
-- Expands question-attachments and answer-attachments buckets to support all document,
-- archive, software, APK, and zipped folder uploads up to 50MB per attachment.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    UPDATE storage.buckets
    SET
      file_size_limit = 52428800,
      allowed_mime_types = NULL
    WHERE id IN ('question-attachments', 'answer-attachments');
  END IF;
END $$;


-- Migration 0011: Dual-Wallet Helper Coins, Reward Store, ID Card Skins, Custom Titles & Question Bounties

-- 1. Extend profiles with spendable coin wallet & equippable store cosmetics
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS coin_balance INTEGER NOT NULL DEFAULT 0 CHECK (coin_balance >= 0),
  ADD COLUMN IF NOT EXISTS equipped_card_skin TEXT,
  ADD COLUMN IF NOT EXISTS equipped_title TEXT NOT NULL DEFAULT '' CHECK (char_length(equipped_title) <= 60),
  ADD COLUMN IF NOT EXISTS profile_banner_theme TEXT NOT NULL DEFAULT 'default' CHECK (char_length(profile_banner_theme) <= 60);

-- 2. Extend questions with Helper Coin Bounty support
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS bounty_coins INTEGER NOT NULL DEFAULT 0 CHECK (bounty_coins >= 0),
  ADD COLUMN IF NOT EXISTS bounty_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS bounty_awarded_answer_id UUID REFERENCES public.answers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS bounty_awarded_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_questions_bounty_active
  ON public.questions (bounty_coins DESC, created_at DESC)
  WHERE bounty_coins > 0 AND status <> 'removed';

-- Backfill coins 1:1 for existing contributors who already earned reputation prior to 0011
UPDATE public.profiles
SET coin_balance = reputation_points
WHERE coin_balance = 0 AND reputation_points > 0;

-- 3. Store Catalog, Coin Ledger, Inventory & Redemption Queue Tables
CREATE TABLE IF NOT EXISTS public.store_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('card_skin', 'profile_title', 'banner_theme', 'certificate', 'coupon', 'merch', 'voucher')),
  price_coins INTEGER NOT NULL CHECK (price_coins >= 10),
  min_rank public.rank_level NOT NULL DEFAULT 'Bronze Helper',
  requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  stock_remaining INTEGER CHECK (stock_remaining IS NULL OR stock_remaining >= 0),
  icon TEXT NOT NULL DEFAULT 'Sparkles',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.coin_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN (
    'earned_reputation',
    'upvote_revoked',
    'penalty_deduction',
    'spend_store',
    'bounty_lock',
    'bounty_reward',
    'bounty_refund',
    'admin_grant'
  )),
  coins_delta INTEGER NOT NULL CHECK (coins_delta <> 0),
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  source_type TEXT NOT NULL DEFAULT 'system',
  source_id UUID,
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coin_transactions_user_created
  ON public.coin_transactions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.store_items(id) ON DELETE CASCADE,
  purchased_coins INTEGER NOT NULL CHECK (purchased_coins >= 0),
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, item_id)
);

CREATE INDEX IF NOT EXISTS idx_user_inventory_user
  ON public.user_inventory (user_id, purchased_at DESC);

CREATE TABLE IF NOT EXISTS public.store_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.store_items(id) ON DELETE RESTRICT,
  coins_spent INTEGER NOT NULL CHECK (coins_spent >= 1),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'fulfilled', 'rejected')),
  delivery_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  reward_code TEXT,
  reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewer_notes TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_store_redemptions_user_status
  ON public.store_redemptions (user_id, status, created_at DESC);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['store_items', 'store_redemptions'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
  END LOOP;
END $$;

-- 4. Seed rich default Reward Store catalog (digital instant perks + career certificates + vouchers/merch)
INSERT INTO public.store_items (
  slug, name, description, category, price_coins, min_rank, requires_approval, stock_remaining, icon, metadata, sort_order
) VALUES
  (
    'title-bug-hunter',
    'Bug Hunter Title',
    'Equip a glowing "Bug Hunter" flair tag beside your name across questions and answers.',
    'profile_title',
    50,
    'Bronze Helper',
    FALSE,
    NULL,
    'Bug',
    '{"title":"Bug Hunter","color":"#38bdf8"}'::jsonb,
    10
  ),
  (
    'title-code-architect',
    'Code Architect Title',
    'Showcase deep engineering clarity with the "Code Architect" contributor badge.',
    'profile_title',
    120,
    'Bronze Helper',
    FALSE,
    NULL,
    'Cpu',
    '{"title":"Code Architect","color":"#a855f7"}'::jsonb,
    20
  ),
  (
    'title-speed-solver',
    'Speed Solver Title',
    'Stand out in threads with the electric "Speed Solver" contributor flair.',
    'profile_title',
    200,
    'Silver Helper',
    FALSE,
    NULL,
    'Zap',
    '{"title":"Speed Solver","color":"#fbbf24"}'::jsonb,
    30
  ),
  (
    'banner-aurora-midnight',
    'Aurora Midnight Profile Theme',
    'Applies an atmospheric Aurora Midnight glowing border and hero gradient to your profile.',
    'banner_theme',
    150,
    'Bronze Helper',
    FALSE,
    NULL,
    'Sparkles',
    '{"theme":"aurora-midnight"}'::jsonb,
    40
  ),
  (
    'banner-solar-eclipse',
    'Solar Eclipse Profile Theme',
    'Applies an amber-crimson Solar Eclipse premium aura to your public profile header.',
    'banner_theme',
    300,
    'Silver Helper',
    FALSE,
    NULL,
    'Flame',
    '{"theme":"solar-eclipse"}'::jsonb,
    50
  ),
  (
    'skin-cyber-neon',
    'Cyber Neon Shield Skin',
    'Custom cyan & magenta neon circuit skin for your official Collector Shield ID Card.',
    'card_skin',
    250,
    'Silver Helper',
    FALSE,
    NULL,
    'Shield',
    '{"editionSuffix":"CYBER NEON","framePrimary":"#22d3ee","frameSecondary":"#db2777","frameHighlight":"#a5f3fc","glowColor":"rgba(34, 211, 238, 0.6)","surfaceTop":"#071a2b","surfaceBottom":"#050712","nameplateBg":"#091224"}'::jsonb,
    60
  ),
  (
    'skin-emerald-matrix',
    'Emerald Matrix Shield Skin',
    'Tactical emerald & gold-edge Shield ID Card skin for engineering specialists.',
    'card_skin',
    350,
    'Silver Helper',
    FALSE,
    NULL,
    'ShieldCheck',
    '{"editionSuffix":"EMERALD MATRIX","framePrimary":"#10b981","frameSecondary":"#047857","frameHighlight":"#6ee7b7","glowColor":"rgba(16, 185, 129, 0.58)","surfaceTop":"#072219","surfaceBottom":"#040b08","nameplateBg":"#071712"}'::jsonb,
    70
  ),
  (
    'skin-royal-dragon',
    'Royal Dragon Shield Skin',
    'Crimson & imperial gold armored frame for high-impact community solvers.',
    'card_skin',
    500,
    'Silver Helper',
    FALSE,
    NULL,
    'Crown',
    '{"editionSuffix":"ROYAL DRAGON","framePrimary":"#f43f5e","frameSecondary":"#b45309","frameHighlight":"#fde047","glowColor":"rgba(244, 63, 94, 0.6)","surfaceTop":"#280912","surfaceBottom":"#090407","nameplateBg":"#19070d"}'::jsonb,
    80
  ),
  (
    'skin-galaxy-holo',
    'Galaxy Holographic Shield Skin',
    'Ultra-rare cosmic violet & starlight diamond holographic skin for top leaders.',
    'card_skin',
    750,
    'Gold Helper',
    FALSE,
    NULL,
    'Gem',
    '{"editionSuffix":"GALAXY HOLO","framePrimary":"#818cf8","frameSecondary":"#c026d3","frameHighlight":"#f0abfc","glowColor":"rgba(168, 85, 247, 0.65)","surfaceTop":"#1b1038","surfaceBottom":"#05030e","nameplateBg":"#110826"}'::jsonb,
    90
  ),
  (
    'certificate-mastery',
    'Verified Contribution Certificate',
    'Instant serial-verified printable GlobalQA Mastery Certificate for resumes & LinkedIn.',
    'certificate',
    400,
    'Silver Helper',
    FALSE,
    NULL,
    'Award',
    '{"issuer":"GlobalQA Community Platform","format":"Printable Serial Certificate"}'::jsonb,
    100
  ),
  (
    'coupon-cloud-devtools',
    'Cloud & DevTools 30% Partner Coupon',
    'Admin-issued partner discount voucher for cloud hosting & learning platforms.',
    'coupon',
    600,
    'Silver Helper',
    TRUE,
    100,
    'Ticket',
    '{"partner":"GlobalQA Learning & Cloud Partners"}'::jsonb,
    110
  ),
  (
    'merch-globalqa-kit',
    'GlobalQA Sticker & T-Shirt Kit',
    'Official GlobalQA contributor sticker pack and merch request reviewed by admins.',
    'merch',
    1500,
    'Gold Helper',
    TRUE,
    50,
    'Gift',
    '{"shipping":"Collect shipping email/address in delivery note"}'::jsonb,
    120
  ),
  (
    'voucher-tech-gift',
    'Tech Gift Card Voucher ($10 / Rs.500)',
    'Admin-verified contributor reward voucher issued after anti-abuse reputation audit.',
    'voucher',
    2500,
    'Gold Helper',
    TRUE,
    25,
    'CreditCard',
    '{"denomination":"$10 / Rs.500 Digital Gift Voucher"}'::jsonb,
    130
  )
ON CONFLICT (slug) DO NOTHING;

-- 5. Strengthen privileged column protection triggers on profiles & questions
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND pg_trigger_depth() < 2 AND NOT public.is_admin() THEN
    NEW.reputation_points := OLD.reputation_points;
    NEW.rank_level := OLD.rank_level;
    NEW.contribution_tier := OLD.contribution_tier;
    NEW.verified_expert_since := OLD.verified_expert_since;
    NEW.questions_count := OLD.questions_count;
    NEW.answers_count := OLD.answers_count;
    NEW.best_answers_count := OLD.best_answers_count;
    NEW.helpful_contributions_count := OLD.helpful_contributions_count;
    NEW.followers_count := OLD.followers_count;
    NEW.following_count := OLD.following_count;
    NEW.coin_balance := OLD.coin_balance;
    NEW.equipped_card_skin := OLD.equipped_card_skin;
    NEW.equipped_title := OLD.equipped_title;
    NEW.profile_banner_theme := OLD.profile_banner_theme;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_question_bounty_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') AND pg_trigger_depth() < 2 AND NOT public.is_admin() THEN
    NEW.bounty_coins := OLD.bounty_coins;
    NEW.bounty_expires_at := OLD.bounty_expires_at;
    NEW.bounty_awarded_answer_id := OLD.bounty_awarded_answer_id;
    NEW.bounty_awarded_to := OLD.bounty_awarded_to;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_question_bounty_columns ON public.questions;
CREATE TRIGGER trg_protect_question_bounty_columns
  BEFORE UPDATE ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.protect_question_bounty_columns();

-- 6. Atomic Server Coin Ledger & Reputation-to-Coins Sync Trigger
CREATE OR REPLACE FUNCTION public.apply_coin_event(
  p_user_id UUID,
  p_actor_id UUID,
  p_tx_type TEXT,
  p_coins_delta INTEGER,
  p_source_type TEXT DEFAULT 'system',
  p_source_id UUID DEFAULT NULL,
  p_reason TEXT DEFAULT ''
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_current_coins INTEGER;
  v_new_coins INTEGER;
  v_effective_delta INTEGER;
BEGIN
  IF COALESCE(p_coins_delta, 0) = 0 THEN
    SELECT coin_balance INTO v_current_coins FROM public.profiles WHERE id = p_user_id;
    RETURN COALESCE(v_current_coins, 0);
  END IF;

  SELECT coin_balance INTO v_current_coins
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF v_current_coins IS NULL THEN
    RAISE EXCEPTION 'Profile not found for coin update';
  END IF;

  IF p_coins_delta < 0 AND p_tx_type IN ('spend_store', 'bounty_lock') AND v_current_coins + p_coins_delta < 0 THEN
    RAISE EXCEPTION 'Insufficient Helper Coins (have %, need %)', v_current_coins, ABS(p_coins_delta);
  END IF;

  v_new_coins := GREATEST(0, v_current_coins + p_coins_delta);
  v_effective_delta := v_new_coins - v_current_coins;

  IF v_effective_delta = 0 THEN
    RETURN v_current_coins;
  END IF;

  UPDATE public.profiles
  SET coin_balance = v_new_coins
  WHERE id = p_user_id;

  INSERT INTO public.coin_transactions (
    user_id, actor_id, tx_type, coins_delta, balance_after, source_type, source_id, reason
  ) VALUES (
    p_user_id, p_actor_id, p_tx_type, v_effective_delta, v_new_coins, COALESCE(p_source_type, 'system'), p_source_id, COALESCE(p_reason, '')
  );

  RETURN v_new_coins;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_reputation_tx_coin_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tx_type TEXT;
BEGIN
  IF COALESCE(NEW.points_delta, 0) = 0 THEN
    RETURN NEW;
  END IF;

  IF NEW.points_delta > 0 THEN
    v_tx_type := 'earned_reputation';
  ELSIF NEW.event_type IN ('upvote_revoked', 'best_answer_revoked') THEN
    v_tx_type := 'upvote_revoked';
  ELSE
    v_tx_type := 'penalty_deduction';
  END IF;

  PERFORM public.apply_coin_event(
    NEW.user_id,
    NEW.actor_id,
    v_tx_type,
    NEW.points_delta,
    NEW.source_type,
    NEW.source_id,
    CASE
      WHEN NEW.points_delta > 0 THEN 'Earned coins: ' || COALESCE(NULLIF(NEW.reason, ''), NEW.event_type::text)
      ELSE 'Coin deduction: ' || COALESCE(NULLIF(NEW.reason, ''), NEW.event_type::text)
    END
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reputation_tx_coin_sync ON public.reputation_transactions;
CREATE TRIGGER trg_reputation_tx_coin_sync
  AFTER INSERT ON public.reputation_transactions
  FOR EACH ROW EXECUTE FUNCTION public.handle_reputation_tx_coin_sync();

-- 7. Purchase Store Item RPC (with Rank Gating, Anti-Abuse Check, Inventory & Auto-Equip)
CREATE OR REPLACE FUNCTION public.purchase_store_item(
  p_item_id UUID,
  p_delivery_details JSONB DEFAULT '{}'::jsonb,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item RECORD;
  v_profile RECORD;
  v_account_status public.account_status;
  v_existing_inv UUID;
  v_recent_penalty UUID;
  v_new_balance INTEGER;
  v_redemption_id UUID;
  v_reward_code TEXT := NULL;
  v_redemption_status TEXT;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Forbidden: actor mismatch';
  END IF;

  SELECT account_status INTO v_account_status FROM public.users WHERE id = p_actor_id;
  IF v_account_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Active account required to redeem store items';
  END IF;

  SELECT * INTO v_item FROM public.store_items WHERE id = p_item_id FOR UPDATE;
  IF v_item.id IS NULL OR NOT v_item.is_active THEN
    RAISE EXCEPTION 'Store item is unavailable';
  END IF;

  IF v_item.stock_remaining IS NOT NULL AND v_item.stock_remaining <= 0 THEN
    RAISE EXCEPTION 'This reward is currently out of stock';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_actor_id FOR UPDATE;
  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  IF public.rank_order(v_profile.rank_level) < public.rank_order(v_item.min_rank) THEN
    RAISE EXCEPTION 'Requires at least % rank to unlock this item', v_item.min_rank::text;
  END IF;

  IF v_item.category IN ('card_skin', 'profile_title', 'banner_theme', 'certificate') THEN
    SELECT id INTO v_existing_inv
    FROM public.user_inventory
    WHERE user_id = p_actor_id AND item_id = p_item_id;
    IF v_existing_inv IS NOT NULL THEN
      RAISE EXCEPTION 'You already own this item';
    END IF;
  END IF;

  IF v_item.requires_approval THEN
    SELECT id INTO v_recent_penalty
    FROM public.reputation_transactions
    WHERE user_id = p_actor_id
      AND points_delta < 0
      AND event_type::text LIKE 'penalty_%'
      AND created_at > NOW() - INTERVAL '7 days'
    LIMIT 1;
    IF v_recent_penalty IS NOT NULL THEN
      RAISE EXCEPTION 'Vouchers & merch redemptions are temporarily locked for 7 days after a moderation penalty';
    END IF;
  END IF;

  v_new_balance := public.apply_coin_event(
    p_actor_id,
    p_actor_id,
    'spend_store',
    -v_item.price_coins,
    'store_item',
    v_item.id,
    'Purchased: ' || v_item.name
  );

  IF v_item.stock_remaining IS NOT NULL THEN
    UPDATE public.store_items
    SET stock_remaining = stock_remaining - 1
    WHERE id = v_item.id;
  END IF;

  IF v_item.category IN ('card_skin', 'profile_title', 'banner_theme', 'certificate') THEN
    INSERT INTO public.user_inventory (user_id, item_id, purchased_coins)
    VALUES (p_actor_id, v_item.id, v_item.price_coins)
    ON CONFLICT (user_id, item_id) DO NOTHING;
  END IF;

  -- Auto-equip cosmetic perks immediately upon purchase
  IF v_item.category = 'card_skin' THEN
    UPDATE public.profiles SET equipped_card_skin = v_item.slug WHERE id = p_actor_id;
  ELSIF v_item.category = 'profile_title' THEN
    UPDATE public.profiles
    SET equipped_title = COALESCE(NULLIF(v_item.metadata ->> 'title', ''), v_item.name)
    WHERE id = p_actor_id;
  ELSIF v_item.category = 'banner_theme' THEN
    UPDATE public.profiles
    SET profile_banner_theme = COALESCE(NULLIF(v_item.metadata ->> 'theme', ''), v_item.slug)
    WHERE id = p_actor_id;
  END IF;

  IF v_item.category IN ('certificate', 'coupon', 'merch', 'voucher') THEN
    IF v_item.category = 'certificate' THEN
      v_redemption_status := 'fulfilled';
      v_reward_code := 'CERT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    ELSE
      v_redemption_status := 'pending';
    END IF;

    INSERT INTO public.store_redemptions (
      user_id, item_id, coins_spent, status, delivery_details, reward_code
    ) VALUES (
      p_actor_id,
      v_item.id,
      v_item.price_coins,
      v_redemption_status,
      COALESCE(p_delivery_details, '{}'::jsonb),
      v_reward_code
    )
    RETURNING id INTO v_redemption_id;
  END IF;

  INSERT INTO public.notifications (
    recipient_id, type, title, body, entity_type, entity_id, link
  ) VALUES (
    p_actor_id,
    'announcement',
    CASE
      WHEN v_item.requires_approval THEN 'Redemption Submitted: ' || v_item.name
      ELSE 'Reward Unlocked: ' || v_item.name
    END,
    CASE
      WHEN v_item.requires_approval THEN 'Spent ' || v_item.price_coins || ' Helper Coins. Admin review & reward code dispatch is pending.'
      WHEN v_reward_code IS NOT NULL THEN 'Your Verified Contribution Certificate (' || v_reward_code || ') is ready in the Reward Store!'
      ELSE 'Unlocked with ' || v_item.price_coins || ' Helper Coins and equipped on your profile.'
    END,
    'store_item',
    v_item.id,
    '/store'
  );

  RETURN jsonb_build_object(
    'status', 'purchased',
    'item_slug', v_item.slug,
    'coin_balance', v_new_balance,
    'redemption_id', v_redemption_id,
    'reward_code', v_reward_code
  );
END;
$$;

-- 8. Equip / Unequip Owned Cosmetic Perks RPC
CREATE OR REPLACE FUNCTION public.equip_store_item(
  p_category TEXT,
  p_item_slug TEXT DEFAULT NULL,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item RECORD;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Forbidden: actor mismatch';
  END IF;

  IF p_category NOT IN ('card_skin', 'profile_title', 'banner_theme') THEN
    RAISE EXCEPTION 'Unsupported cosmetic category';
  END IF;

  IF p_item_slug IS NULL OR trim(p_item_slug) = '' THEN
    IF p_category = 'card_skin' THEN
      UPDATE public.profiles SET equipped_card_skin = NULL WHERE id = p_actor_id;
    ELSIF p_category = 'profile_title' THEN
      UPDATE public.profiles SET equipped_title = '' WHERE id = p_actor_id;
    ELSIF p_category = 'banner_theme' THEN
      UPDATE public.profiles SET profile_banner_theme = 'default' WHERE id = p_actor_id;
    END IF;
    RETURN jsonb_build_object('status', 'unequipped', 'category', p_category);
  END IF;

  SELECT s.* INTO v_item
  FROM public.store_items s
  JOIN public.user_inventory inv ON inv.item_id = s.id
  WHERE inv.user_id = p_actor_id
    AND s.slug = p_item_slug
    AND s.category = p_category;

  IF v_item.id IS NULL THEN
    RAISE EXCEPTION 'You do not own this store item yet';
  END IF;

  IF p_category = 'card_skin' THEN
    UPDATE public.profiles SET equipped_card_skin = v_item.slug WHERE id = p_actor_id;
  ELSIF p_category = 'profile_title' THEN
    UPDATE public.profiles
    SET equipped_title = COALESCE(NULLIF(v_item.metadata ->> 'title', ''), v_item.name)
    WHERE id = p_actor_id;
  ELSIF p_category = 'banner_theme' THEN
    UPDATE public.profiles
    SET profile_banner_theme = COALESCE(NULLIF(v_item.metadata ->> 'theme', ''), v_item.slug)
    WHERE id = p_actor_id;
  END IF;

  RETURN jsonb_build_object('status', 'equipped', 'category', p_category, 'item_slug', v_item.slug);
END;
$$;

-- 9. Attach or Boost Question Bounty with Helper Coins
CREATE OR REPLACE FUNCTION public.add_question_bounty(
  p_question_id UUID,
  p_coins INTEGER,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_question RECORD;
  v_new_balance INTEGER;
  v_total_bounty INTEGER;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Forbidden: actor mismatch';
  END IF;
  IF COALESCE(p_coins, 0) < 25 OR p_coins > 5000 THEN
    RAISE EXCEPTION 'Bounty amount must be between 25 and 5,000 Helper Coins';
  END IF;

  SELECT id, author_id, status, is_solved, bounty_coins, title
  INTO v_question
  FROM public.questions
  WHERE id = p_question_id
  FOR UPDATE;

  IF v_question.id IS NULL THEN
    RAISE EXCEPTION 'Question not found';
  END IF;
  IF v_question.author_id <> p_actor_id THEN
    RAISE EXCEPTION 'Only the question owner can add a coin bounty';
  END IF;
  IF v_question.status <> 'open' OR v_question.is_solved THEN
    RAISE EXCEPTION 'Bounties can only be added to open, unsolved questions';
  END IF;

  v_new_balance := public.apply_coin_event(
    p_actor_id,
    p_actor_id,
    'bounty_lock',
    -p_coins,
    'question_bounty',
    p_question_id,
    'Attached +' || p_coins || ' Coin bounty to "' || left(v_question.title, 70) || '"'
  );

  UPDATE public.questions
  SET
    bounty_coins = bounty_coins + p_coins,
    bounty_expires_at = NOW() + INTERVAL '14 days'
  WHERE id = p_question_id
  RETURNING bounty_coins INTO v_total_bounty;

  RETURN jsonb_build_object(
    'status', 'bounty_added',
    'bounty_coins', v_total_bounty,
    'coin_balance', v_new_balance
  );
END;
$$;

-- 10. Upgrade select_best_answer to atomically pay out any active Question Bounty to the winning author
CREATE OR REPLACE FUNCTION public.select_best_answer(
  p_question_id UUID,
  p_answer_id UUID,
  p_actor_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_question RECORD;
  v_answer RECORD;
  v_actor_role public.user_role;
  v_prev_answer RECORD;
  v_best_pts INTEGER;
  v_prev_net INTEGER;
  v_bounty_paid INTEGER := 0;
BEGIN
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF auth.uid() IS NOT NULL AND auth.uid() <> p_actor_id THEN
    RAISE EXCEPTION 'Forbidden: actor mismatch with authenticated session';
  END IF;

  SELECT role INTO v_actor_role FROM public.users WHERE id = p_actor_id;
  SELECT id, author_id, best_answer_id, title, bounty_coins, bounty_awarded_to
  INTO v_question
  FROM public.questions WHERE id = p_question_id FOR UPDATE;

  IF v_question.id IS NULL THEN
    RAISE EXCEPTION 'Question not found';
  END IF;

  IF v_question.author_id <> p_actor_id AND v_actor_role NOT IN ('moderator', 'admin') THEN
    RAISE EXCEPTION 'Only the question owner or a moderator can select the best answer';
  END IF;

  SELECT id, question_id, author_id, is_removed INTO v_answer
  FROM public.answers WHERE id = p_answer_id AND question_id = p_question_id;

  IF v_answer.id IS NULL OR v_answer.is_removed THEN
    RAISE EXCEPTION 'Answer not found for this question';
  END IF;

  IF v_question.best_answer_id = p_answer_id THEN
    RETURN jsonb_build_object('status', 'already_selected', 'best_answer_id', p_answer_id);
  END IF;

  v_best_pts := public.get_reputation_point_setting('best_answer_selected', 50);

  IF v_question.best_answer_id IS NOT NULL THEN
    SELECT id, author_id INTO v_prev_answer FROM public.answers WHERE id = v_question.best_answer_id;
    UPDATE public.answers SET is_best_answer = FALSE WHERE id = v_question.best_answer_id;
    IF v_prev_answer.author_id IS NOT NULL THEN
      UPDATE public.profiles
      SET best_answers_count = GREATEST(0, best_answers_count - 1)
      WHERE id = v_prev_answer.author_id;

      SELECT COALESCE(SUM(points_delta), 0) INTO v_prev_net
      FROM public.reputation_transactions
      WHERE user_id = v_prev_answer.author_id
        AND source_type = 'best_answer'
        AND source_id = v_prev_answer.id
        AND event_type IN ('best_answer_selected', 'best_answer_revoked');

      IF v_prev_net > 0 THEN
        PERFORM public.apply_reputation_event(
          v_prev_answer.author_id,
          p_actor_id,
          'best_answer_revoked',
          -v_prev_net,
          'best_answer',
          v_prev_answer.id,
          NULL,
          'Best answer changed by question owner'
        );
      END IF;
    END IF;
  END IF;

  UPDATE public.answers SET is_best_answer = TRUE WHERE id = p_answer_id;
  UPDATE public.questions
  SET
    best_answer_id = p_answer_id,
    is_solved = TRUE,
    status = CASE WHEN status = 'open' THEN 'solved' ELSE status END,
    solved_at = COALESCE(solved_at, NOW())
  WHERE id = p_question_id;

  IF v_answer.author_id <> v_question.author_id THEN
    UPDATE public.profiles
    SET
      best_answers_count = best_answers_count + 1,
      helpful_contributions_count = helpful_contributions_count + 1
    WHERE id = v_answer.author_id;

    PERFORM public.apply_reputation_event(
      v_answer.author_id,
      p_actor_id,
      'best_answer_selected',
      v_best_pts,
      'best_answer',
      p_answer_id,
      'best_answer_selected:' || p_answer_id::text,
      'Selected as best answer on "' || left(v_question.title, 80) || '"'
    );

    -- Pay out active bounty once upon solving
    IF COALESCE(v_question.bounty_coins, 0) > 0 AND v_question.bounty_awarded_to IS NULL THEN
      v_bounty_paid := v_question.bounty_coins;
      PERFORM public.apply_coin_event(
        v_answer.author_id,
        p_actor_id,
        'bounty_reward',
        v_bounty_paid,
        'question_bounty',
        p_question_id,
        'Won +' || v_bounty_paid || ' Coin Bounty on "' || left(v_question.title, 70) || '"'
      );
      UPDATE public.questions
      SET
        bounty_awarded_answer_id = p_answer_id,
        bounty_awarded_to = v_answer.author_id
      WHERE id = p_question_id;
    END IF;

    PERFORM public.award_badge_if_missing(v_answer.author_id, 'problem-solver', NULL, 'Received first Best Answer');

    INSERT INTO public.notifications (
      recipient_id, actor_id, type, title, body, entity_type, entity_id, link
    ) VALUES (
      v_answer.author_id,
      p_actor_id,
      'best_answer',
      'Your answer was selected as the Best Answer!',
      'You earned +' || v_best_pts || ' reputation' ||
        CASE WHEN v_bounty_paid > 0 THEN ' and +' || v_bounty_paid || ' Bounty Coins' ELSE '' END ||
        ' for solving "' || left(v_question.title, 80) || '"',
      'question',
      p_question_id,
      '/questions/' || p_question_id::text || '#answer-' || p_answer_id::text
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'selected',
    'best_answer_id', p_answer_id,
    'bounty_paid', v_bounty_paid
  );
END;
$$;

-- 11. Admin Store Redemption Review RPC (approves/issues reward code OR rejects & refunds coins)
CREATE OR REPLACE FUNCTION public.review_store_redemption(
  p_redemption_id UUID,
  p_status TEXT,
  p_reward_code TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT '',
  p_reviewer_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_red RECORD;
  v_item_name TEXT;
  v_reviewer_role public.user_role;
BEGIN
  IF p_reviewer_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT role INTO v_reviewer_role FROM public.users WHERE id = p_reviewer_id;
  IF v_reviewer_role NOT IN ('admin', 'moderator') THEN
    RAISE EXCEPTION 'Staff privileges required to review store redemptions';
  END IF;

  IF p_status NOT IN ('approved', 'fulfilled', 'rejected') THEN
    RAISE EXCEPTION 'Invalid redemption status';
  END IF;

  SELECT * INTO v_red FROM public.store_redemptions WHERE id = p_redemption_id FOR UPDATE;
  IF v_red.id IS NULL THEN
    RAISE EXCEPTION 'Redemption request not found';
  END IF;
  IF v_red.status IN ('fulfilled', 'rejected') THEN
    RAISE EXCEPTION 'This redemption request is already finalized';
  END IF;

  SELECT name INTO v_item_name FROM public.store_items WHERE id = v_red.item_id;

  UPDATE public.store_redemptions
  SET
    status = p_status,
    reward_code = COALESCE(NULLIF(trim(COALESCE(p_reward_code, '')), ''), reward_code),
    reviewer_notes = COALESCE(p_notes, ''),
    reviewer_id = p_reviewer_id,
    reviewed_at = NOW()
  WHERE id = p_redemption_id;

  IF p_status = 'rejected' THEN
    PERFORM public.apply_coin_event(
      v_red.user_id,
      p_reviewer_id,
      'bounty_refund',
      v_red.coins_spent,
      'store_redemption',
      v_red.id,
      'Refunded ' || v_red.coins_spent || ' Coins for rejected reward: ' || COALESCE(v_item_name, 'Store Item')
    );

    UPDATE public.store_items
    SET stock_remaining = CASE WHEN stock_remaining IS NOT NULL THEN stock_remaining + 1 ELSE NULL END
    WHERE id = v_red.item_id;
  END IF;

  INSERT INTO public.notifications (
    recipient_id, actor_id, type, title, body, entity_type, entity_id, link
  ) VALUES (
    v_red.user_id,
    p_reviewer_id,
    'announcement',
    CASE
      WHEN p_status = 'rejected' THEN 'Reward Redemption Refunded: ' || COALESCE(v_item_name, 'Item')
      ELSE 'Reward Redemption ' || initcap(p_status) || ': ' || COALESCE(v_item_name, 'Item')
    END,
    CASE
      WHEN p_status = 'rejected' THEN COALESCE(NULLIF(p_notes, ''), 'Request could not be fulfilled.') || ' Your ' || v_red.coins_spent || ' Helper Coins have been refunded.'
      WHEN NULLIF(trim(COALESCE(p_reward_code, '')), '') IS NOT NULL THEN 'Code / Voucher: ' || trim(p_reward_code) || COALESCE(NULLIF(' — ' || p_notes, ' — '), '')
      ELSE COALESCE(NULLIF(p_notes, ''), 'Your reward request has been updated to ' || p_status || '.')
    END,
    'store_redemption',
    v_red.id,
    '/store'
  );

  RETURN jsonb_build_object('status', p_status, 'redemption_id', p_redemption_id);
END;
$$;

-- 12. RLS Policies & Function Grants
ALTER TABLE public.store_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coin_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS store_items_select_public ON public.store_items;
CREATE POLICY store_items_select_public ON public.store_items
  FOR SELECT USING (is_active = TRUE OR public.is_staff());
DROP POLICY IF EXISTS store_items_manage_admin ON public.store_items;
CREATE POLICY store_items_manage_admin ON public.store_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS coin_transactions_select_own ON public.coin_transactions;
CREATE POLICY coin_transactions_select_own ON public.coin_transactions
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS user_inventory_select_own ON public.user_inventory;
CREATE POLICY user_inventory_select_own ON public.user_inventory
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS store_redemptions_select_own ON public.store_redemptions;
CREATE POLICY store_redemptions_select_own ON public.store_redemptions
  FOR SELECT USING (user_id = auth.uid() OR public.is_staff());

REVOKE ALL ON FUNCTION public.handle_reputation_tx_coin_sync() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_question_bounty_columns() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_coin_event(uuid, uuid, text, integer, text, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_store_redemption(uuid, text, text, text, uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.purchase_store_item(uuid, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_store_item(uuid, jsonb, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.equip_store_item(text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.equip_store_item(text, text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.add_question_bounty(uuid, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_question_bounty(uuid, integer, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.select_best_answer(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.select_best_answer(uuid, uuid, uuid) TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.apply_coin_event(uuid, uuid, text, integer, text, uuid, text) TO service_role;
    GRANT EXECUTE ON FUNCTION public.purchase_store_item(uuid, jsonb, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.equip_store_item(text, text, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.add_question_bounty(uuid, integer, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.select_best_answer(uuid, uuid, uuid) TO service_role;
    GRANT EXECUTE ON FUNCTION public.review_store_redemption(uuid, text, text, text, uuid) TO service_role;
  END IF;
END $$;
