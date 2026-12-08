# Security Architecture & Safeguards

1. **Row Level Security (RLS)**: Enabled on all 27 PostgreSQL tables in `0006_rls_policies.sql`.
2. **Reputation & Rank Integrity**:
   - `protect_profile_privileged_columns` trigger strips client-side edits to `reputation_points`, `rank_level`, `contribution_tier`, `verified_expert_since`, and stat counters when executed by `anon` or `authenticated` roles.
   - `reputation_transactions` has NO client `INSERT`, `UPDATE`, or `DELETE` RLS policies; only `SECURITY DEFINER` triggers/RPCs and verified admin server calls mutate points.
   - Self-voting is rejected at database trigger level (`handle_vote_before_write`).
   - Duplicate rewards (submit answer, upvote toggle farming, best answer, helpful comment, verified helpful bonus) are prevented via unique `dedupe_key` / `helpful_marks` constraints and net transaction checks.
3. **Secrets Isolation**: `SUPABASE_SERVICE_ROLE_KEY` is checked with a runtime guard in `@globalqa/supabase` so it throws immediately if ever invoked in a browser bundle.
4. **Rate Limiting & Anti-Spam**: Sliding-window API rate limits plus database `BEFORE INSERT` triggers on questions and answers enforcing configurable fair-use hourly caps.
5. **XSS & Injection Prevention**: Parameterized Supabase/PostgreSQL queries everywhere; `MarkdownContent.tsx` renders rich formatting and code blocks purely via React elements without `dangerouslySetInnerHTML`.
6. **Private Credential Protection**: `expert-credentials` storage bucket is private (`public = FALSE`) and accessible only to the submitting user and moderators/admins.
7. **Audit Logging**: All moderator/admin actions (`moderation_logs`) and reputation adjustments (`reputation_transactions`) are recorded with actor, target, reason, and timestamp.
8. **HTTP Security Headers**: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy` configured in `next.config.ts`.
