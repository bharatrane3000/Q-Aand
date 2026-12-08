# Supabase Setup Guide (Free Tier)

1. Create a free account at [supabase.com](https://supabase.com/) and create a new PostgreSQL project.
2. Open **Project Settings → API** and copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL` & `EXPO_PUBLIC_SUPABASE_URL`
   - **anon public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY` & `EXPO_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role secret key** → `SUPABASE_SERVICE_ROLE_KEY` (keep strictly on the server; never put in `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*`).
3. **Push PostgreSQL Migrations**:
   Using Supabase CLI:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
   Or paste `supabase/migrations/0001_extensions_and_enums.sql` through `0008_seed_defaults.sql` sequentially in the Supabase Dashboard **SQL Editor**.
4. **Configure Authentication**:
   - Under **Authentication → URL Configuration**, set Site URL to your app URL (`http://localhost:3000` or your Vercel domain) and add Redirect URLs:
     - `http://localhost:3000/auth/callback`
     - `https://your-domain.com/auth/callback`
     - `globalqa://auth/callback`
   - Under **Authentication → Providers → Google**, optionally add your free Google Cloud OAuth Client ID and Secret.
5. **Promote your first Administrator (Two Options)**:
   - **Option A (Automatic via Environment Variable)**: Set `ADMIN_BOOTSTRAP_EMAIL=your-email@example.com` in `apps/web/.env.local` (or Vercel Environment Variables) alongside `SUPABASE_SERVICE_ROLE_KEY`. As soon as you register, verify your email, and sign in, your account is automatically promoted to `admin`.
   - **Option B (Direct SQL)**: Register a user via `/register`, then run in Supabase SQL Editor:
     ```sql
     UPDATE public.users SET role = 'admin' WHERE email = 'your-admin@example.com';
     ```
6. **Verify Storage & Realtime**:
   - `0007_storage_buckets.sql` provisions `avatars`, `question-attachments`, `answer-attachments`, and private `expert-credentials`.
   - `0008_seed_defaults.sql` enables Realtime on `notifications`, `messages`, `answers`, and `questions`.
