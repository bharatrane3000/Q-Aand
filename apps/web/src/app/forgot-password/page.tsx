'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Mail, Loader2 } from 'lucide-react';
import { forgotPasswordSchema } from '@globalqa/shared';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isWebSupabaseConfigured()) {
      setError('Supabase environment is not configured.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const parsed = forgotPasswordSchema.safeParse({ email: cleanEmail });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid email');
      return;
    }

    setLoading(true);
    try {
      const supabase = createWebBrowserClient();
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        }
      );
      if (resetErr) {
        setError(resetErr.message);
        return;
      }
      setSent(true);
    } catch {
      setError('Unexpected error sending reset link');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="card-surface p-6 sm:p-8 space-y-5">
        <h1 className="text-xl font-bold">Reset your password</h1>
        <p className="text-sm text-[var(--text-muted)]">
          Enter your email address and we will send you a secure recovery link.
        </p>

        {sent ? (
          <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-sm text-emerald-200">
            Recovery email sent! Check your inbox for the reset link.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="input-surface w-full px-3.5 py-2.5 text-sm"
            />
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
              <span>Send Reset Link</span>
            </button>
          </form>
        )}

        <Link href="/login" className="block text-center text-xs text-indigo-400 hover:underline">
          Back to Sign In
        </Link>
      </div>
    </div>
  );
}
