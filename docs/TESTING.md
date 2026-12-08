# Testing & Verification Suite

## 1. Real PostgreSQL Database & Reputation Engine Tests (`npm run test:db`)
Uses `@electric-sql/pglite` (real WebAssembly PostgreSQL with `pgcrypto` and `pg_trgm` extensions) to execute every migration file (`0001`–`0008`) verbatim and test:
- 15 categories, 9 default badges, and auth-to-profile synchronization triggers
- +2 answer submission, +10 upvote, +50 best answer selection, +3 helpful comment, +15 verified helpful bonus
- Strict anti-self-voting trigger rejection
- Duplicate reward & upvote-toggle farming prevention
- Automatic rank upgrades (`Bronze Helper` → `Silver` → `Gold` → `Diamond` → `Legend Helper`) and notifications
- Separation between `experienced_contributor` and admin-reviewed `verified_expert`
- Global, Experts, Country, and Snapshot leaderboards
- Private messaging block enforcement and single-vote community polls
- RLS privilege-column tampering protection (`protect_profile_privileged_columns`) and penalty floor behavior

## 2. Shared & Web/Mobile Automated Tests (`npm test`)
- `@globalqa/shared`: Rank thresholds, progress percentages, Zod schemas, file upload validation, multilingual translations (`en`, `hi`, `mr`).
- `@globalqa/web`: Sliding-window rate limiting, `/api/health`, `/api/ai/assist` validation and AI-Assisted labeling.
- `@globalqa/mobile`: Shared schema validation, rank utilities, and multilingual integration.

## 3. Typechecking & Production Build
- `npm run typecheck`: Typechecks `@globalqa/shared`, `@globalqa/supabase`, `@globalqa/web`, and `@globalqa/mobile`.
- `npm run build`: Compiles shared packages and produces the full optimized Next.js production bundle (`apps/web`).
