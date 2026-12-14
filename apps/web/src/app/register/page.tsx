'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Chrome, Eye, EyeOff, Loader2, UserPlus } from 'lucide-react';
import { registerSchema, SUPPORTED_LANGUAGES } from '@globalqa/shared';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';

function formatRegisterError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('unsupported provider')) {
    return 'Google sign-up is not enabled in Supabase yet. Please register with Email & Password below.';
  }
  if (lower.includes('rate limit')) {
    return 'Email verification limit reached for this hour. Please wait a few minutes and try again.';
  }
  return message;
}

export default function RegisterPage() {
  const [form, setForm] = useState({
    email: '',
    password: '',
    username: '',
    displayName: '',
    country: '',
    preferredLanguage: 'en',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!isWebSupabaseConfigured()) {
      setError('Supabase environment variables are not configured.');
      return;
    }

    const normalizedForm = {
      ...form,
      email: form.email.trim().toLowerCase(),
      username: form.username.trim().toLowerCase(),
      displayName: form.displayName.trim(),
      country: form.country.trim(),
    };

    const parsed = registerSchema.safeParse(normalizedForm);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid registration form');
      return;
    }

    setLoading(true);
    try {
      const supabase = createWebBrowserClient();

      // Try instant server-side registration (auto-confirmed, skips verification email & SMTP limits)
      const apiRes = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      const apiData = (await apiRes.json().catch(() => ({}))) as {
        ok?: boolean;
        fallbackClientSignup?: boolean;
        error?: string;
      };

      if (!apiRes.ok) {
        setError(formatRegisterError(apiData.error ?? 'Registration failed'));
        return;
      }

      if (!apiData.fallbackClientSignup) {
        const { error: loginErr } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (loginErr) {
          setError(formatRegisterError(loginErr.message));
          return;
        }
        window.location.href = '/feed';
        return;
      }

      const { data: existingUsername } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', parsed.data.username.toLowerCase())
        .maybeSingle();

      if (existingUsername) {
        setError('That username is already taken. Please choose another.');
        return;
      }

      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/feed`,
          data: {
            username: parsed.data.username.toLowerCase(),
            display_name: parsed.data.displayName,
            country: parsed.data.country,
            preferred_language: parsed.data.preferredLanguage,
          },
        },
      });

      if (signUpErr) {
        setError(formatRegisterError(signUpErr.message));
        return;
      }

      if (data.session) {
        window.location.href = '/feed';
      } else {
        setSuccessMsg(
          'Account created! Please check your email inbox and click the verification link to activate your session.'
        );
      }
    } catch {
      setError('Unexpected registration error');
    } finally {
      setLoading(false);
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
        redirectTo: `${window.location.origin}/auth/callback?next=/feed`,
      },
    });
    if (oauthErr) {
      setError(formatRegisterError(oauthErr.message));
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="card-surface p-6 sm:p-8 space-y-6">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-bold">Join the Global Community</h1>
          <p className="text-sm text-[var(--text-muted)]">
            One World. Unlimited Questions. Unlimited Answers.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-indigo-500/50 text-sm font-semibold transition"
        >
          <Chrome className="w-4 h-4 text-cyan-400" />
          <span>Sign up with Google</span>
        </button>

        {successMsg ? (
          <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-sm text-emerald-200 flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>{successMsg}</div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  placeholder="Aarav Sharma"
                  className="input-surface w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Unique Username
                </label>
                <input
                  type="text"
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="aarav_dev"
                  className="input-surface w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="input-surface w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Password (min 8 chars, upper + lower + number)
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Country (optional)
                </label>
                <input
                  type="text"
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  placeholder="India, USA, UK..."
                  className="input-surface w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Preferred Language
                </label>
                <select
                  value={form.preferredLanguage}
                  onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
                  className="input-surface w-full px-3.5 py-2.5 text-sm"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span>Create Account</span>
            </button>
          </form>
        )}

        <p className="text-center text-xs text-[var(--text-muted)]">
          Already have an account?{' '}
          <Link href="/login" className="text-indigo-400 hover:underline font-semibold">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
