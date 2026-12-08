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
