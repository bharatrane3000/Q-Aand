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
