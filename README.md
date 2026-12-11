# GlobalQA — Global Q&A Community Platform

> **One World. Unlimited Questions. Unlimited Answers.**

A production-ready global Question & Answer community ecosystem consisting of:
- **Website & Protected Admin Dashboard (`apps/web`)**: Next.js App Router, React, TypeScript, Tailwind CSS
- **Android Application (`apps/mobile`)**: React Native with Expo Router, TypeScript, Push Notifications, APK & AAB build configs
- **Backend & Database (`supabase/`)**: PostgreSQL, Supabase Auth (Email + Google OAuth), Supabase Storage, Supabase Realtime, Row Level Security, and PL/pgSQL Reputation & Rank Engine
- **Shared Monorepo Packages (`packages/shared`, `packages/supabase`)**: Shared domain types, Zod validation schemas, rank/reputation utilities, EN/HI/MR translations, and typed Supabase queries

---

## Key Features

- **Authentication & Profiles**: Email/password, Google OAuth, email verification, password reset, unique usernames, avatars, bio/country/language preferences, permanent account deletion, session management, RBAC (`user`, `moderator`, `admin`).
- **Question & Answer Engine**: Unlimited fair-use questions, rich Markdown & code snippets, file/image uploads, categories & tags, save/share/report/close/reopen/solve, live Similar Question Suggestions, Best Answer selection, threaded comments, upvote/downvote, answer sorting (`helpful`, `votes`, `latest`).
- **Contribution-Based Ranking & Automatic Rank Levels**:
  - Submit Answer: `+2` | Receive Upvote: `+10` | Best Answer: `+50` | Helpful Comment: `+3` | Verified Helpful Bonus: `+15`
  - **Ranks**: Bronze Helper (`0–499`), Silver Helper (`500–1,499`), Gold Helper (`1,500–4,999`), Diamond Helper (`5,000–9,999`), Legend Helper (`10,000+`)
  - Immutable `reputation_transactions` audit trail, server-side triggers preventing self-voting & duplicate rewards, configurable point settings.
- **Expert Verification Separation**: Three distinct identities (`Normal Member`, `Experienced Contributor`, `Verified Expert`). High reputation never auto-promotes someone to a Verified Expert; credentials must be submitted and manually approved by moderators.
- **Global Leaderboards**: Global, Monthly, Weekly, Category-wise, Country-wise, Top Experts, and Top Problem Solvers. Monthly/weekly rankings reset per period while lifetime reputation never resets.
- **Social, Notifications, Multilingual & Optional AI**: Follow users, 1:1 Realtime private messaging, user blocking, community polls, in-app + Expo Android push notifications, English/Hindi/Marathi + expandable language support, non-destructive translation assistance, and clearly labeled optional AI-assisted helpers.
- **Protected Admin Dashboard (`/admin`)**: Analytics, user & moderator management, content moderation, expert verification review, reports & appeals, category & badge management, reputation adjustments, announcements, platform settings, and immutable audit logs.

---

## Monorepo Structure

```text
.
├── apps/
│   ├── web/                  # Next.js website + /admin dashboard + API routes
│   └── mobile/               # React Native + Expo Android mobile app
├── packages/
│   ├── shared/               # Types, Zod schemas, rank/reputation helpers, i18n
│   └── supabase/             # Typed Supabase clients & shared query layer
├── supabase/
│   ├── config.toml           # Supabase CLI local configuration
│   ├── migrations/           # 0001..0008 PostgreSQL schema, triggers, RLS, seed defaults
│   └── seed.sql              # Optional local development sample seed
├── tests/
│   └── db/                   # Real PostgreSQL migration & trigger tests via PGlite
└── docs/                     # Setup, Deployment, Android Build & Security guides
```

---

## Quick Start

1. **Install dependencies**:
   ```bash
   npm install --legacy-peer-deps
   ```
2. **Configure Supabase**: Follow [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) to create a free-tier Supabase project and push `supabase/migrations/*.sql`.
3. **Set environment variables**: Copy `.env.example` to `apps/web/.env.local` and `apps/mobile/.env`.
4. **Run locally on your PC (or expose globally via free Cloudflare Tunnel)**:
   - **Local PC only**: Double-click [Start-GlobalQA.cmd](Start-GlobalQA.cmd) (or `node scripts/run-globalqa.mjs web`) to save all PostgreSQL data & uploaded files in `data/` on your PC and open `http://localhost:3000`.
   - **PC storage + Permanent Fixed Global URL**: Double-click [Start-GlobalQA-Global.cmd](Start-GlobalQA-Global.cmd) (or run `node scripts/run-globalqa.mjs global`). Default **Tailscale Funnel** mode exposes your PC globally on one fixed `https://<device>.<tailnet>.ts.net` URL with no custom domain required (use `--tunnel cloudflare` or `CLOUDFLARE_TUNNEL_TOKEN` for Cloudflare Tunnel).
   - Other launcher modes: `Start-GlobalQA.cmd dev` (hot reload), `Start-GlobalQA.cmd mobile` (Expo Android), `Start-GlobalQA.cmd backup` (snapshot `data/`), `Start-GlobalQA.cmd check` (run all checks & tests).
   - Or via npm workspaces (use a folder path without `&`):
     ```bash
     npm run dev:web
     npm run dev:mobile
     ```
5. **Run verification tests**:
   ```bash
   npm run test:db
   npm test
   npm run typecheck
   npm run build
   ```

See [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for complete instructions.
