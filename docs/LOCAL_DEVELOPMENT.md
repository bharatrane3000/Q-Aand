# Local Development Guide

## Prerequisites
- Node.js 20+ and npm 10+
- Free-tier Supabase project (see [SUPABASE_SETUP.md](SUPABASE_SETUP.md))

## 1. Install Dependencies
```bash
npm install --legacy-peer-deps
npm run build:shared
npm run build:supabase
```

> **Windows PowerShell Note**: If PowerShell execution policy restricts `.ps1` shims, invoke `npm.cmd` and `npx.cmd` directly.

## 2. Configure Environment Variables
- Copy `.env.example` to `apps/web/.env.local` and fill in your Supabase keys.
- Copy `apps/mobile/.env.example` to `apps/mobile/.env` and fill in your public Supabase keys.

## 3. Start the Website & Admin Dashboard
```bash
npm run dev:web
```
Open `http://localhost:3000`.

## 4. Start the Android / Expo App
```bash
npm run dev:mobile
```
Scan the QR code with **Expo Go** on Android or press `a` if an Android Emulator is running.

## 5. Run All Automated Checks
```bash
npm run test:db     # Executes all 8 SQL migrations + triggers/RLS tests on real PGlite Postgres
npm test            # Runs unit & API tests across @globalqa/shared and @globalqa/web
npm run typecheck   # Typechecks all workspaces
npm run build       # Builds shared packages and Next.js production bundle
```
