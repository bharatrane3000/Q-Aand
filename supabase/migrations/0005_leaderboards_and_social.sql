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
