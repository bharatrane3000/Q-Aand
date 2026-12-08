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
