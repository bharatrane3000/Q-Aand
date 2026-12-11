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

-- Trigger functions & internal helpers must never be directly invocable via anon/authenticated PostgREST RPC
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

-- Signed-in user mutation RPCs must not be executable by anon
REVOKE ALL ON FUNCTION public.select_best_answer(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.select_best_answer(uuid, uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_comment_helpful(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_comment_helpful(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.award_verified_helpful_bonus(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.award_verified_helpful_bonus(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.cast_poll_vote(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_poll_vote(uuid, uuid, uuid) TO authenticated;

-- Ensure Supabase service_role (when present) retains explicit execute access for admin & cron endpoints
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
