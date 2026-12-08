'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  BadgeCheck,
  Loader2,
  LogOut,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  SUPPORTED_LANGUAGES,
  validateUploadFile,
  type AttachmentMeta,
  type Category,
  type ExpertApplication,
} from '@globalqa/shared';
import { AppShell } from '@/components/ui/AppShell';
import { useApp } from '@/components/providers/AppProvider';
import { createWebBrowserClient, isWebSupabaseConfigured } from '@/lib/supabase/client';
import { Avatar } from '@/components/ui/Avatar';

export default function SettingsPage() {
  const params = useSearchParams();
  const initialTab = params.get('tab') === 'expert' ? 'expert' : 'profile';
  const { user, profile, refreshUser, setLanguage, signOut } = useApp();

  const [tab, setTab] = useState<'profile' | 'expert' | 'security'>(initialTab);
  const [categories, setCategories] = useState<Category[]>([]);

  // Profile form
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [country, setCountry] = useState(profile?.country ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState(
    profile?.preferred_language ?? 'en'
  );
  const [expertiseText, setExpertiseText] = useState(
    (profile?.category_expertise ?? []).join(', ')
  );
  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile?.avatar_url ?? null);

  // Expert application form
  const [expertApps, setExpertApps] = useState<ExpertApplication[]>([]);
  const [expCategoryId, setExpCategoryId] = useState('');
  const [fullLegalName, setFullLegalName] = useState('');
  const [headline, setHeadline] = useState('');
  const [credentialsSummary, setCredentialsSummary] = useState('');
  const [yearsExp, setYearsExp] = useState(3);
  const [proofDocs, setProofDocs] = useState<AttachmentMeta[]>([]);

  // Appeal form
  const [appealText, setAppealText] = useState('');

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.display_name);
    setUsername(profile.username);
    setBio(profile.bio);
    setCountry(profile.country);
    setPreferredLanguage(profile.preferred_language);
    setExpertiseText((profile.category_expertise ?? []).join(', '));
    setAvatarUrl(profile.avatar_url);
  }, [profile]);

  useEffect(() => {
    if (!isWebSupabaseConfigured()) return;
    const supabase = createWebBrowserClient();
    void supabase
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .then(({ data }) => {
        const list = (data ?? []) as Category[];
        setCategories(list);
        if (list[0]) setExpCategoryId(list[0].id);
      });

    if (user) {
      void supabase
        .from('expert_applications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .then(({ data }) => setExpertApps((data ?? []) as ExpertApplication[]));
    }
  }, [user]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setError('');
    const check = validateUploadFile(file, 'avatar');
    if (!check.valid) {
      setError(check.error);
      return;
    }
    const supabase = createWebBrowserClient();
    const path = `${user.id}/avatar-${Date.now()}.${file.name.split('.').pop() || 'png'}`;
    const { error: upErr } = await supabase.storage
      .from('avatars')
      .upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) {
      setError(upErr.message);
      return;
    }
    const { data: pub } = supabase.storage.from('avatars').getPublicUrl(path);
    setAvatarUrl(pub.publicUrl);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setMsg('');
    setError('');
    try {
      const supabase = createWebBrowserClient();
      const categoryExpertise = expertiseText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      const { error: updErr } = await supabase
        .from('profiles')
        .update({
          display_name: displayName,
          username: username.toLowerCase(),
          bio,
          country,
          preferred_language: preferredLanguage,
          category_expertise: categoryExpertise,
          avatar_url: avatarUrl,
        })
        .eq('id', user.id);

      if (updErr) {
        setError(updErr.message);
        return;
      }
      setLanguage(preferredLanguage);
      await refreshUser();
      setMsg('Profile updated successfully.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadCredential = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setError('');
    const supabase = createWebBrowserClient();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${user.id}/${Date.now()}-${safeName}`;
    const { error: upErr } = await supabase.storage
      .from('expert-credentials')
      .upload(path, file, { contentType: file.type });
    if (upErr) {
      setError(upErr.message);
      return;
    }
    setProofDocs((prev) => [
      ...prev,
      { name: file.name, url: path, path, mimeType: file.type, size: file.size },
    ]);
  };

  const handleSubmitExpertApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setMsg('');
    setError('');
    try {
      const supabase = createWebBrowserClient();
      const { data, error: appErr } = await supabase
        .from('expert_applications')
        .insert({
          user_id: user.id,
          category_id: expCategoryId,
          full_legal_name: fullLegalName,
          headline,
          credentials_summary: credentialsSummary,
          years_experience: yearsExp,
          proof_urls: proofDocs,
        })
        .select()
        .single();

      if (appErr) {
        setError(appErr.message);
        return;
      }
      setExpertApps((prev) => [data as ExpertApplication, ...prev]);
      setMsg('Expert verification application submitted for moderator review.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (
      !confirm(
        'Are you absolutely sure you want to permanently delete your account? This action cannot be undone.'
      )
    ) {
      return;
    }
    const res = await fetch('/api/auth/delete-account', { method: 'POST' });
    if (res.ok) {
      window.location.href = '/';
    } else {
      const data = await res.json();
      setError(data.error || 'Could not delete account');
    }
  };

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || appealText.trim().length < 15) return;
    const supabase = createWebBrowserClient();
    const { error: apErr } = await supabase.from('appeals').insert({
      user_id: user.id,
      appeal_text: appealText.trim(),
    });
    if (apErr) setError(apErr.message);
    else {
      setAppealText('');
      setMsg('Appeal submitted for staff review.');
    }
  };

  return (
    <AppShell>
      <div className="max-w-3xl space-y-6">
        <h1 className="text-2xl font-bold">Account &amp; Profile Settings</h1>

        <div className="flex gap-2">
          {[
            { key: 'profile', label: 'Profile & Language' },
            { key: 'expert', label: 'Expert Verification' },
            { key: 'security', label: 'Sessions & Deletion' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as 'profile' | 'expert' | 'security')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                tab === item.key
                  ? 'bg-indigo-600/20 text-indigo-300 border-indigo-500/40'
                  : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {msg && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-300">
            {msg}
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
            {error}
          </div>
        )}

        {tab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="card-surface p-6 space-y-4">
            <div className="flex items-center gap-4">
              <Avatar src={avatarUrl} name={displayName || 'User'} size={64} />
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Upload Profile Photo</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="input-surface w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="input-surface w-full px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Biography</label>
              <textarea
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share your background and areas you love helping with..."
                className="input-surface w-full px-3.5 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">Country</label>
                <input
                  type="text"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="input-surface w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  Preferred Language
                </label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="input-surface w-full px-3.5 py-2 text-sm"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.name} ({l.nativeName})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                Category Expertise (comma-separated)
              </label>
              <input
                type="text"
                value={expertiseText}
                onChange={(e) => setExpertiseText(e.target.value)}
                placeholder="Programming, Science, Finance"
                className="input-surface w-full px-3.5 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>Save Profile</span>
            </button>
          </form>
        )}

        {tab === 'expert' && (
          <div className="space-y-5">
            <form
              onSubmit={handleSubmitExpertApplication}
              className="card-surface p-6 space-y-4"
            >
              <div className="flex items-center gap-2 text-emerald-300 font-bold">
                <BadgeCheck className="w-5 h-5" />
                <span>Apply for Verified Expert Status</span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Verified Expert badges require manual moderator review of your domain credentials. Reputation points alone never grant professional verification.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Full Legal Name</label>
                  <input
                    type="text"
                    required
                    value={fullLegalName}
                    onChange={(e) => setFullLegalName(e.target.value)}
                    className="input-surface w-full px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Primary Domain</label>
                  <select
                    value={expCategoryId}
                    onChange={(e) => setExpCategoryId(e.target.value)}
                    className="input-surface w-full px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-medium">Expert Headline</label>
                  <input
                    type="text"
                    required
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g., Principal Distributed Systems Architect"
                    className="input-surface w-full px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Years Experience</label>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    value={yearsExp}
                    onChange={(e) => setYearsExp(Number(e.target.value))}
                    className="input-surface w-full px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium">Credentials Summary</label>
                <textarea
                  rows={4}
                  required
                  minLength={20}
                  value={credentialsSummary}
                  onChange={(e) => setCredentialsSummary(e.target.value)}
                  placeholder="Degrees, certifications, licenses, publications, or verifiable industry roles..."
                  className="input-surface w-full px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs font-semibold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>Upload Supporting Certificate / ID (Private Bucket)</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,application/pdf"
                    onChange={handleUploadCredential}
                    className="hidden"
                  />
                </label>
                {proofDocs.length > 0 && (
                  <p className="text-xs text-emerald-400 mt-1">
                    {proofDocs.length} supporting document(s) attached.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
              >
                Submit Application
              </button>
            </form>

            {expertApps.length > 0 && (
              <div className="card-surface p-5 space-y-3">
                <h2 className="text-sm font-bold">Your Applications</h2>
                {expertApps.map((app) => (
                  <div
                    key={app.id}
                    className="elevated-surface p-3 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold">{app.headline}</div>
                      {app.reviewer_notes && (
                        <div className="text-[var(--text-muted)]">Note: {app.reviewer_notes}</div>
                      )}
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-white/10 font-semibold uppercase">
                      {app.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'security' && (
          <div className="space-y-5">
            <div className="card-surface p-6 space-y-3">
              <h2 className="text-base font-bold">Session Management</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Signed in as {user?.email}. You can sign out of this browser or revoke all active sessions across web and mobile devices.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => void signOut(false)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold"
                >
                  <LogOut className="w-4 h-4" /> Sign Out This Device
                </button>
                <button
                  type="button"
                  onClick={() => void signOut(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/35 text-xs font-semibold"
                >
                  <ShieldAlert className="w-4 h-4" /> Sign Out All Devices
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmitAppeal} className="card-surface p-6 space-y-3">
              <h2 className="text-base font-bold">Moderation or Suspension Appeal</h2>
              <textarea
                rows={3}
                value={appealText}
                onChange={(e) => setAppealText(e.target.value)}
                placeholder="Explain why a moderation action or penalty should be reviewed..."
                className="input-surface w-full px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Submit Appeal
              </button>
            </form>

            <div className="card-surface p-6 space-y-3 border-rose-500/35">
              <h2 className="text-base font-bold text-rose-400">Danger Zone: Account Deletion</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Permanently deletes your authentication record and profile from GlobalQA.
              </p>
              <button
                type="button"
                onClick={() => void handleDeleteAccount()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold"
              >
                <Trash2 className="w-4 h-4" /> Permanently Delete Account
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
