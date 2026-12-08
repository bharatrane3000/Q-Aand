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
