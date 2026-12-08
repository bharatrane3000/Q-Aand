# Deployment Guide (Free-Tier Stack)

## 1. GitHub Repository
```bash
git init
git add .
git commit -m "feat: initial GlobalQA monorepo platform"
git branch -M main
git remote add origin https://github.com/<your-org>/<your-repo>.git
git push -u origin main
```
CI checks in `.github/workflows/ci.yml` run automatically on every push and PR.

## 2. Website & Admin Dashboard (Vercel Free Tier)
1. Import the GitHub repository in [Vercel](https://vercel.com/).
2. Set **Root Directory** to `apps/web`.
3. Set **Build Command** to `cd ../.. && npm run build:shared && npm run build:supabase && npm run build:web`.
4. Add Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_APP_URL` (e.g. `https://your-domain.com`)
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_BOOTSTRAP_EMAIL` (your verified email — automatically promotes you to `admin` on sign-in)
   - `CRON_SECRET` (random 32+ char secret for `/api/cron/leaderboard` daily snapshots)
   - Optional: `GEMINI_API_KEY`
5. **Custom Domain**: Add your domain under **Project Settings → Domains** and update your DNS `CNAME` / `A` records as instructed by Vercel. Update `NEXT_PUBLIC_APP_URL` and Supabase Auth Redirect URLs to match.

## 3. Android APK & Android App Bundle (Expo EAS Free Tier)
See [ANDROID_BUILD.md](ANDROID_BUILD.md) for generating installable `.apk` and Play Store `.aab` binaries.
