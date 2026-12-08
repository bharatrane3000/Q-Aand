import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BadgeCheck,
  CheckCircle2,
  Globe,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import {
  BRAND_NAME,
  BRAND_TAGLINE,
  INITIAL_CATEGORIES,
  RANK_LEVELS,
} from '@globalqa/shared';
import {
  createServerSupabaseClient,
  getServerUserContext,
  isServerSupabaseConfigured,
} from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  const { configured } = await getServerUserContext();

  let stats = { questions: 0, answers: 0, members: 0, experts: 0 };
  if (configured && isServerSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const [q, a, u, e] = await Promise.all([
        supabase.from('questions').select('id', { count: 'exact', head: true }).neq('status', 'removed'),
        supabase.from('answers').select('id', { count: 'exact', head: true }).eq('is_removed', false),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('contribution_tier', 'verified_expert'),
      ]);
      stats = {
        questions: q.count ?? 0,
        answers: a.count ?? 0,
        members: u.count ?? 0,
        experts: e.count ?? 0,
      };
    } catch {
      // Leave zeros if DB not yet migrated
    }
  }

  return (
    <div className="space-y-20 pb-16">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-[var(--border-subtle)]">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.18),_transparent_65%)] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 py-16 sm:py-24 relative">
          <div className="max-w-3xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-xs font-semibold">
              <Globe className="w-3.5 h-3.5" />
              <span>{BRAND_TAGLINE}</span>
            </div>

            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-[var(--text-primary)] leading-[1.1]">
              Ask any question. <br />
              <span className="bg-gradient-to-r from-indigo-400 via-cyan-400 to-emerald-400 bg-clip-text text-transparent">
                Earn reputation by helping the world.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-2xl leading-relaxed">
              {BRAND_NAME} connects curious minds and knowledgeable contributors across 15+ global domains. Every genuine answer, upvote, helpful comment, and solved problem grows your rank from Bronze Helper to Legend Helper.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/feed"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition shadow-lg shadow-indigo-600/25"
              >
                <span>Explore Community Feed</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/ask"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-indigo-500/50 text-[var(--text-primary)] font-semibold transition"
              >
                <span>Ask a Question</span>
              </Link>
              <Link
                href="/register"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold transition"
              >
                <span>Join Free</span>
              </Link>
            </div>

            {/* Live Community Counters */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-8">
              {[
                { label: 'Questions Asked', value: stats.questions, icon: MessageSquare },
                { label: 'Answers Shared', value: stats.answers, icon: CheckCircle2 },
                { label: 'Global Members', value: stats.members, icon: Users },
                { label: 'Verified Experts', value: stats.experts, icon: BadgeCheck },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <div key={s.label} className="card-surface p-4">
                    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <Icon className="w-4 h-4 text-indigo-400" />
                      <span>{s.label}</span>
                    </div>
                    <div className="text-2xl font-bold text-[var(--text-primary)] mt-1">
                      {s.value.toLocaleString()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Contribution Reputation System */}
      <section className="max-w-7xl mx-auto px-4 space-y-8">
        <div className="max-w-2xl space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
            Contribution-Based Ranking
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            Every helpful contribution builds auditable reputation
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            Server-validated reputation transactions protect the integrity of every point. Self-voting and duplicate farming are strictly blocked.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { pts: '+2', title: 'Submit an Answer', desc: 'Share clear, thoughtful solutions to open questions.' },
            { pts: '+10', title: 'Receive an Upvote', desc: 'Earn points whenever peers validate your insight.' },
            { pts: '+50', title: 'Best Answer Selected', desc: 'When the question owner accepts your answer.' },
            { pts: '+3', title: 'Helpful Comment', desc: 'Clarify nuances or add key references.' },
            { pts: '+15', title: 'Verified Helpful Bonus', desc: 'Awarded by Verified Experts & Moderators.' },
          ].map((item) => (
            <div key={item.title} className="card-surface p-5 space-y-2">
              <div className="text-2xl font-extrabold text-emerald-400">{item.pts} pts</div>
              <div className="font-semibold text-[var(--text-primary)]">{item.title}</div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* 5 Global Rank Levels */}
        <div className="card-surface p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400" />
              <h3 className="text-lg font-bold">Global Rank Progression</h3>
            </div>
            <Link href="/leaderboard" className="text-sm text-indigo-400 hover:underline font-medium">
              Explore Global Leaderboards →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {RANK_LEVELS.map((rank) => (
              <div
                key={rank.level}
                style={{ borderColor: rank.borderColor, backgroundColor: rank.bgColor }}
                className="rounded-xl border p-4 space-y-1.5"
              >
                <div className="font-bold text-sm" style={{ color: rank.color }}>
                  {rank.level}
                </div>
                <div className="text-xs font-mono text-[var(--text-primary)]">
                  {rank.maxPoints !== null
                    ? `${rank.minPoints.toLocaleString()} – ${rank.maxPoints.toLocaleString()} pts`
                    : `${rank.minPoints.toLocaleString()}+ pts`}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
                  {rank.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Three Contribution Identities */}
      <section className="max-w-7xl mx-auto px-4 space-y-6">
        <div className="max-w-2xl space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
            Trust & Expertise Separation
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold">
            Community Experience vs. Independently Verified Expertise
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="card-surface p-6 space-y-3">
            <Users className="w-6 h-6 text-slate-400" />
            <h3 className="text-lg font-bold">Normal Member</h3>
            <p className="text-sm text-[var(--text-muted)]">
              Anyone worldwide can register free, ask unlimited fair-use questions, answer discussions, and save bookmarks.
            </p>
          </div>
          <div className="card-surface p-6 space-y-3 border-indigo-500/35">
            <Sparkles className="w-6 h-6 text-indigo-400" />
            <h3 className="text-lg font-bold text-indigo-300">Experienced Contributor</h3>
            <p className="text-sm text-[var(--text-muted)]">
              Automatically unlocked via sustained community reputation (500+ pts or 5+ Best Answers). Represents helpfulness, never automatic professional licensing.
            </p>
          </div>
          <div className="card-surface p-6 space-y-3 border-emerald-500/40">
            <ShieldCheck className="w-6 h-6 text-emerald-400" />
            <h3 className="text-lg font-bold text-emerald-300">Verified Expert</h3>
            <p className="text-sm text-[var(--text-muted)]">
              Granted exclusively after human admin/moderator review of uploaded professional or academic credentials.
            </p>
            <Link href="/experts" className="text-xs text-emerald-400 hover:underline inline-block font-semibold">
              Browse Verified Experts →
            </Link>
          </div>
        </div>
      </section>

      {/* 15 Categories */}
      <section className="max-w-7xl mx-auto px-4 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold">Explore 15 Global Knowledge Categories</h2>
            <p className="text-sm text-[var(--text-muted)]">
              From Programming and Science to Law, Finance, Health, and General Questions.
            </p>
          </div>
          <Link href="/categories" className="text-sm font-medium text-indigo-400 hover:underline shrink-0">
            All Categories →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {INITIAL_CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={`/categories/${cat.slug}`}
              className="card-surface p-4 hover:border-indigo-500/45 transition flex items-start gap-3.5"
            >
              <div
                style={{ backgroundColor: `${cat.color}20`, color: cat.color }}
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-bold text-sm"
              >
                <Award className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="font-semibold text-[var(--text-primary)]">{cat.name}</div>
                <p className="text-xs text-[var(--text-muted)] line-clamp-2">{cat.description}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
