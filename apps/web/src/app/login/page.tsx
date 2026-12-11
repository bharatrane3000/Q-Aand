'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Chrome, Eye, EyeOff, Loader2, LogIn, MailCheck } from 'lucide-react';
import { loginSchema } from '@globalqa/shared';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';

function formatAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('unsupported provider')) {
    return 'Google sign-in is not enabled in Supabase yet. Please sign in with Email & Password.';
  }
  if (lower.includes('rate limit')) {
    return 'Too many email requests in the last hour. Please wait a few minutes and try again.';
  }
  return message;
}

function LoginFormContent() {
  const params = useSearchParams();
  const rawNext = params.get('next') || '/feed';
  const nextPath = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/feed';
  const callbackError = params.get('error');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState('');
  const [error, setError] = useState(
    callbackError
      ? callbackError === 'auth_callback_failed'
        ? 'Authentication link expired or invalid. Please try again.'
        : callbackError
      : ''
  );

  const needsVerification = error.toLowerCase().includes('not confirmed');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResendMsg('');
    if (!isWebSupabaseConfigured()) {
      setError('Supabase environment variables are not configured.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const parsed = loginSchema.safeParse({ email: cleanEmail, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid credentials');
      return;
    }

    setLoading(true);
    try {
      const supabase = createWebBrowserClient();
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (signInErr) {
        setError(formatAuthError(signInErr.message));
        return;
      }
      window.location.href = nextPath;
    } catch {
      setError('Unexpected error signing in');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Enter your email address above first.');
      return;
    }
    setResending(true);
    setResendMsg('');
    try {
      const supabase = createWebBrowserClient();
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: cleanEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (resendErr) {
        setError(formatAuthError(resendErr.message));
        return;
      }
      setError('');
      setResendMsg('Verification email sent! Check your Inbox and Spam folder.');
    } catch {
      setError('Failed to resend verification email.');
    } finally {
      setResending(false);
    }
  };

  const handleGoogle = async () => {
    if (!isWebSupabaseConfigured()) {
      setError('Supabase environment variables are not configured.');
      return;
    }
    const supabase = createWebBrowserClient();
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      },
    });
    if (oauthErr) {
      setError(formatAuthError(oauthErr.message));
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="card-surface p-6 sm:p-8 space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-bold">Welcome back</h1>
          <p className="text-sm text-[var(--text-muted)]">
            Sign in to ask questions, submit answers, and build your global reputation.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-indigo-500/50 text-sm font-semibold transition"
        >
          <Chrome className="w-4 h-4 text-cyan-400" />
          <span>Continue with Google</span>
        </button>

        <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
          <div className="flex-1 h-px bg-[var(--border-subtle)]" />
          <span>OR EMAIL</span>
          <div className="flex-1 h-px bg-[var(--border-subtle)]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="input-surface w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Password</label>
              <Link href="/forgot-password" className="text-xs text-indigo-400 hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="input-surface w-full px-3.5 py-2.5 pr-10 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {resendMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-300">
              {resendMsg}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300 space-y-2">
              <p>{error}</p>
              {needsVerification && (
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={resending}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-semibold transition disabled:opacity-50"
                >
                  {resending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MailCheck className="w-3.5 h-3.5" />}
                  <span>Resend verification email</span>
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
            <span>Sign In</span>
          </button>
        </form>

        <p className="text-center text-xs text-[var(--text-muted)]">
          New to GlobalQA?{' '}
          <Link href="/register" className="text-indigo-400 hover:underline font-semibold">
            Create free account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto px-4 py-16 text-center text-sm text-[var(--text-muted)]">
          Loading sign in...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
