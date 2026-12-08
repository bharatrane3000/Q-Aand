'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BadgeCheck,
  FolderCog,
  Megaphone,
  Scale,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { Badge, Category, ExpertApplication, ReportItem } from '@globalqa/shared';

type AdminTab =
  | 'overview'
  | 'users'
  | 'content'
  | 'experts'
  | 'reports'
  | 'categories'
  | 'reputation'
  | 'badges'
  | 'settings';

interface OverviewData {
  analytics: {
    users: number;
    questions: number;
    answers: number;
    pendingReports: number;
    pendingExperts: number;
    pendingAppeals: number;
  };
  recentLogs: Array<{
    id: string;
    action: string;
    target_type: string;
    reason: string;
    created_at: string;
    actor?: { username: string; display_name: string } | null;
  }>;
}

interface AdminUserRow {
  id: string;
  email: string;
  role: 'user' | 'moderator' | 'admin';
  account_status: 'active' | 'suspended' | 'banned' | 'deleted';
  profile?: {
    username: string;
    display_name: string;
    reputation_points: number;
    rank_level: string;
  } | null;
}

export function AdminDashboardClient({ currentRole }: { currentRole: 'admin' | 'moderator' }) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [appeals, setAppeals] = useState<
    Array<{ id: string; user_id: string; appeal_text: string; status: string; appellant?: { username: string } }>
  >([]);
  const [questions, setQuestions] = useState<
    Array<{ id: string; title: string; status: string; author?: { username: string } }>
  >([]);
  const [answers, setAnswers] = useState<
    Array<{ id: string; body: string; is_removed: boolean; author?: { username: string } }>
  >([]);
  const [applications, setApplications] = useState<ExpertApplication[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [settingsRows, setSettingsRows] = useState<
    Array<{ key: string; value: Record<string, unknown>; description: string }>
  >([]);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Quick form states
  const [catForm, setCatForm] = useState({ name: '', slug: '', description: '', color: '#6366f1' });
  const [repForm, setRepForm] = useState({
    user_id: '',
    event_type: 'penalty_spam',
    points_delta: -50,
    reason: '',
  });
  const [badgeForm, setBadgeForm] = useState({
    slug: '',
    name: '',
    description: '',
  });
  const [awardForm, setAwardForm] = useState({ userId: '', badgeSlug: '', reason: '' });
  const [annForm, setAnnForm] = useState({ title: '', body: '', severity: 'info' });

  const loadAll = useCallback(async () => {
    setErrorMsg('');
    try {
      const [ov, us, mod, exp, bdg, stg, catRes] = await Promise.all([
        fetch('/api/admin/overview').then((r) => r.json()),
        fetch('/api/admin/users').then((r) => r.json()),
        fetch('/api/admin/moderation').then((r) => r.json()),
        fetch('/api/admin/experts').then((r) => r.json()),
        fetch('/api/admin/badges').then((r) => r.json()),
        fetch('/api/admin/settings').then((r) => r.json()),
        fetch('/api/questions?limit=1').then(() => null).catch(() => null),
      ]);
      void catRes;
      if (ov.analytics) setOverview(ov);
      if (us.users) setUsers(us.users);
      if (mod.reports) setReports(mod.reports);
      if (mod.appeals) setAppeals(mod.appeals);
      if (mod.questions) setQuestions(mod.questions);
      if (mod.answers) setAnswers(mod.answers);
      if (exp.applications) setApplications(exp.applications);
      if (bdg.badges) setBadges(bdg.badges);
      if (stg.settings) setSettingsRows(stg.settings);
    } catch {
      setErrorMsg('Failed to load admin data');
    }
  }, []);

  useEffect(() => {
    void loadAll();
    // Load categories directly from public endpoint via supabase-js or simple fetch
    import('@/lib/supabase/client').then(({ createWebBrowserClient }) => {
      const supabase = createWebBrowserClient();
      void supabase
        .from('categories')
        .select('*')
        .order('sort_order', { ascending: true })
        .then(({ data }) => {
          if (data) setCategories(data as Category[]);
        });
    });
  }, [loadAll]);

  const notify = (text: string) => {
    setStatusMsg(text);
    setTimeout(() => setStatusMsg(''), 3000);
  };

  const handleUserStatus = async (userId: string, status: 'active' | 'suspended' | 'banned') => {
    const reason = prompt(`Reason for setting status to ${status}:`, 'Policy enforcement') ?? '';
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set_status', userId, status, reason }),
    });
    const data = await res.json();
    if (!res.ok) setErrorMsg(data.error);
    else {
      notify(`User status updated to ${status}`);
      await loadAll();
    }
  };

  const handleUserRole = async (userId: string, role: 'user' | 'moderator' | 'admin') => {
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'set_role', userId, role }),
    });
    const data = await res.json();
    if (!res.ok) setErrorMsg(data.error);
    else {
      notify(`Role updated to ${role}`);
      await loadAll();
    }
  };

  const handleModerateContent = async (
    targetType: 'question' | 'answer',
    targetId: string,
    remove: boolean
  ) => {
    const res = await fetch('/api/admin/moderation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'moderate_content', targetType, targetId, remove }),
    });
    if (res.ok) {
      notify(`${targetType} ${remove ? 'removed' : 'restored'}`);
      await loadAll();
    }
  };

  const handleExpertDecision = async (
    applicationId: string,
    decision: 'approved' | 'rejected' | 'needs_more_info'
  ) => {
    const notes = prompt(`Review notes (${decision}):`, '') ?? '';
    const res = await fetch('/api/admin/experts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId, decision, notes }),
    });
    const data = await res.json();
    if (!res.ok) setErrorMsg(data.error);
    else {
      notify(`Expert application ${decision}`);
      await loadAll();
    }
  };

  const handleResolveReport = async (
    reportId: string,
    status: 'resolved_action_taken' | 'dismissed'
  ) => {
    const resolutionNotes = prompt('Resolution notes:', '') ?? '';
    const res = await fetch('/api/admin/moderation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resolve_report', reportId, status, resolutionNotes }),
    });
    if (res.ok) {
      notify('Report updated');
      await loadAll();
    }
  };

  const handleReviewAppeal = async (appealId: string, decision: 'approved' | 'rejected') => {
    const res = await fetch('/api/admin/moderation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'review_appeal', appealId, decision }),
    });
    if (res.ok) {
      notify(`Appeal ${decision}`);
      await loadAll();
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/categories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(catForm),
    });
    const data = await res.json();
    if (!res.ok) setErrorMsg(data.error);
    else {
      notify('Category created');
      setCatForm({ name: '', slug: '', description: '', color: '#6366f1' });
      setCategories((prev) => [...prev, data.category]);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    const res = await fetch('/api/admin/categories', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    const data = await res.json();
    if (!res.ok) setErrorMsg(data.error);
    else {
      notify('Category deleted');
      setCategories((prev) => prev.filter((c) => c.id !== id));
    }
  };

  const handleReputationAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'adjust_reputation', ...repForm }),
    });
    const data = await res.json();
    if (!res.ok) setErrorMsg(data.error);
    else {
      notify(`Reputation updated (new total: ${data.newPoints} pts)`);
      await loadAll();
    }
  };

  const handleUpdateSetting = async (key: string, jsonText: string) => {
    try {
      const value = JSON.parse(jsonText) as Record<string, unknown>;
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error);
      else notify(`Saved ${key}`);
    } catch {
      setErrorMsg('Invalid JSON syntax in setting editor');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            <ShieldAlert className="w-4 h-4" /> Protected Staff Console ({currentRole.toUpperCase()})
          </div>
          <h1 className="text-2xl font-bold">GlobalQA Admin &amp; Moderation Dashboard</h1>
        </div>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Module Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: 'overview', label: 'Analytics & Audit Logs', icon: Activity },
          { key: 'users', label: 'Users & Moderators', icon: Users },
          { key: 'content', label: 'Questions & Answers', icon: Scale },
          { key: 'experts', label: 'Expert Verification', icon: BadgeCheck },
          { key: 'reports', label: 'Reports & Appeals', icon: ShieldAlert },
          { key: 'categories', label: 'Categories', icon: FolderCog },
          { key: 'reputation', label: 'Reputation & Penalties', icon: Award },
          { key: 'badges', label: 'Badges', icon: Award },
          { key: 'settings', label: 'Settings & Announcements', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as AdminTab)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                tab === item.key
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
                  : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Overview & Audit Logs */}
      {tab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Total Users', val: overview.analytics.users },
              { label: 'Active Questions', val: overview.analytics.questions },
              { label: 'Answers', val: overview.analytics.answers },
              { label: 'Pending Reports', val: overview.analytics.pendingReports },
              { label: 'Expert Reviews', val: overview.analytics.pendingExperts },
              { label: 'Open Appeals', val: overview.analytics.pendingAppeals },
            ].map((m) => (
              <div key={m.label} className="card-surface p-4">
                <div className="text-xs text-[var(--text-muted)]">{m.label}</div>
                <div className="text-2xl font-bold mt-1">{m.val}</div>
              </div>
            ))}
          </div>

          <div className="card-surface p-5 space-y-3">
            <h2 className="font-bold text-base">Immutable Moderation &amp; Audit Logs</h2>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {overview.recentLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-semibold text-amber-300">{log.action}</span>{' '}
                    <span className="text-[var(--text-muted)]">({log.target_type})</span> —{' '}
                    <span>{log.reason || 'No note'}</span>
                  </div>
                  <div className="text-[var(--text-muted)]">
                    by @{log.actor?.username ?? 'system'} •{' '}
                    {new Date(log.created_at).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. Users & Moderator Management */}
      {tab === 'users' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th className="p-3">User</th>
                <th className="p-3">Role</th>
                <th className="p-3">Status</th>
                <th className="p-3">Reputation</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3">
                    <div className="font-semibold">{u.profile?.display_name ?? u.email}</div>
                    <div className="text-[var(--text-muted)]">
                      @{u.profile?.username} • {u.email}
                    </div>
                  </td>
                  <td className="p-3">
                    {currentRole === 'admin' ? (
                      <select
                        value={u.role}
                        onChange={(e) =>
                          void handleUserRole(
                            u.id,
                            e.target.value as 'user' | 'moderator' | 'admin'
                          )
                        }
                        className="input-surface px-2 py-1 text-xs"
                      >
                        <option value="user">user</option>
                        <option value="moderator">moderator</option>
                        <option value="admin">admin</option>
                      </select>
                    ) : (
                      <span>{u.role}</span>
                    )}
                  </td>
                  <td className="p-3 uppercase font-semibold">{u.account_status}</td>
                  <td className="p-3">{u.profile?.reputation_points ?? 0} pts</td>
                  <td className="p-3 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleUserStatus(u.id, 'active')}
                      className="px-2 py-1 rounded bg-emerald-500/15 text-emerald-300"
                    >
                      Activate
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUserStatus(u.id, 'suspended')}
                      className="px-2 py-1 rounded bg-amber-500/15 text-amber-300"
                    >
                      Suspend
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleUserStatus(u.id, 'banned')}
                      className="px-2 py-1 rounded bg-rose-500/15 text-rose-300"
                    >
                      Ban
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 3. Question & Answer Moderation */}
      {tab === 'content' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="card-surface p-4 space-y-3">
            <h2 className="font-bold text-sm">Recent Questions</h2>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {questions.map((q) => (
                <div key={q.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{q.title}</div>
                    <div className="text-[var(--text-muted)]">
                      @{q.author?.username} • Status: {q.status}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleModerateContent('question', q.id, q.status !== 'removed')
                    }
                    className="px-2.5 py-1 rounded bg-rose-500/15 text-rose-300 shrink-0"
                  >
                    {q.status === 'removed' ? 'Restore' : 'Remove'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface p-4 space-y-3">
            <h2 className="font-bold text-sm">Recent Answers</h2>
            <div className="divide-y divide-[var(--border-subtle)] text-xs">
              {answers.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate">{a.body}</div>
                    <div className="text-[var(--text-muted)]">
                      @{a.author?.username} • {a.is_removed ? 'REMOVED' : 'LIVE'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void handleModerateContent('answer', a.id, !a.is_removed)
                    }
                    className="px-2.5 py-1 rounded bg-rose-500/15 text-rose-300 shrink-0"
                  >
                    {a.is_removed ? 'Restore' : 'Remove'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Expert Verification */}
      {tab === 'experts' && (
        <div className="space-y-3">
          {applications.length === 0 ? (
            <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)]">
              No expert verification applications yet.
            </div>
          ) : (
            applications.map((app) => (
              <div key={app.id} className="card-surface p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold">
                      {app.full_legal_name} — {app.headline}
                    </div>
                    <div className="text-[var(--text-muted)]">
                      @{app.applicant?.username} • {app.category?.name} • {app.years_experience} yrs exp
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 uppercase font-bold">
                    {app.status}
                  </span>
                </div>
                <p className="text-[var(--text-secondary)]">{app.credentials_summary}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExpertDecision(app.id, 'approved')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                  >
                    Approve Verified Expert
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExpertDecision(app.id, 'needs_more_info')}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 font-semibold"
                  >
                    Request More Info
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExpertDecision(app.id, 'rejected')}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 font-semibold"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 5. Reports & Appeals */}
      {tab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="card-surface p-4 space-y-3">
            <h2 className="font-bold text-sm">Reports Queue</h2>
            {reports.map((r) => (
              <div key={r.id} className="elevated-surface p-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="font-bold uppercase text-rose-300">
                    {r.target_type} • {r.reason}
                  </span>
                  <span>{r.status}</span>
                </div>
                <p>{r.details}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleResolveReport(r.id, 'resolved_action_taken')}
                    className="px-2.5 py-1 rounded bg-emerald-600/80 text-white"
                  >
                    Resolve Action
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResolveReport(r.id, 'dismissed')}
                    className="px-2.5 py-1 rounded bg-white/10"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="card-surface p-4 space-y-3">
            <h2 className="font-bold text-sm">Suspension Appeals</h2>
            {appeals.map((a) => (
              <div key={a.id} className="elevated-surface p-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold">@{a.appellant?.username}</span>
                  <span className="uppercase">{a.status}</span>
                </div>
                <p>{a.appeal_text}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleReviewAppeal(a.id, 'approved')}
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white"
                  >
                    Approve &amp; Reinstate
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReviewAppeal(a.id, 'rejected')}
                    className="px-2.5 py-1 rounded bg-rose-600 text-white"
                  >
                    Reject Appeal
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6. Categories */}
      {tab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {currentRole === 'admin' && (
            <form onSubmit={handleCreateCategory} className="card-surface p-4 space-y-3 h-fit">
              <h2 className="font-bold text-sm">Add Category</h2>
              <input
                type="text"
                required
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                placeholder="Category Name"
                className="input-surface w-full px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={catForm.slug}
                onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })}
                placeholder="slug-name"
                className="input-surface w-full px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                placeholder="Description"
                className="input-surface w-full px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
              >
                Create Category
              </button>
            </form>
          )}
          <div className="lg:col-span-2 card-surface divide-y divide-[var(--border-subtle)]">
            {categories.map((c) => (
              <div key={c.id} className="p-3.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold">{c.name}</div>
                  <div className="text-[var(--text-muted)]">
                    /{c.slug} • {c.question_count} questions
                  </div>
                </div>
                {currentRole === 'admin' && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteCategory(c.id)}
                    className="px-2.5 py-1 rounded bg-rose-500/15 text-rose-300"
                  >
                    Delete
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 7. Reputation & Penalties */}
      {tab === 'reputation' && (
        <form onSubmit={handleReputationAdjust} className="card-surface p-5 max-w-xl space-y-4">
          <h2 className="font-bold text-base">Reputation Penalty &amp; Adjustment Tool</h2>
          <select
            required
            value={repForm.user_id}
            onChange={(e) => setRepForm({ ...repForm, user_id: e.target.value })}
            className="input-surface w-full px-3 py-2 text-xs"
          >
            <option value="">Select target user...</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                @{u.profile?.username} ({u.profile?.reputation_points ?? 0} pts)
              </option>
            ))}
          </select>
          <select
            value={repForm.event_type}
            onChange={(e) => setRepForm({ ...repForm, event_type: e.target.value })}
            className="input-surface w-full px-3 py-2 text-xs"
          >
            <option value="penalty_spam">Penalty: Confirmed Spam</option>
            <option value="penalty_fake_votes">Penalty: Fake Votes</option>
            <option value="penalty_self_vote">Penalty: Self-Voting Attempt</option>
            <option value="penalty_vote_manipulation">Penalty: Vote Manipulation</option>
            <option value="penalty_duplicate_abuse">Penalty: Duplicate Abuse</option>
            <option value="penalty_malicious">Penalty: Confirmed Malicious Activity</option>
            <option value="admin_adjustment">Manual Admin Adjustment</option>
          </select>
          <input
            type="number"
            required
            value={repForm.points_delta}
            onChange={(e) => setRepForm({ ...repForm, points_delta: Number(e.target.value) })}
            className="input-surface w-full px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            minLength={5}
            value={repForm.reason}
            onChange={(e) => setRepForm({ ...repForm, reason: e.target.value })}
            placeholder="Mandatory audit reason..."
            className="input-surface w-full px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold"
          >
            Apply Auditable Transaction
          </button>
        </form>
      )}

      {/* 8. Badges */}
      {tab === 'badges' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/admin/badges', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(badgeForm),
                });
                if (res.ok) {
                  notify('Badge created');
                  setBadgeForm({ slug: '', name: '', description: '' });
                  await loadAll();
                }
              }}
              className="card-surface p-4 space-y-3"
            >
              <h2 className="font-bold text-sm">Create Custom Badge</h2>
              <input
                type="text"
                required
                placeholder="Slug (e.g. top-mentor)"
                value={badgeForm.slug}
                onChange={(e) => setBadgeForm({ ...badgeForm, slug: e.target.value })}
                className="input-surface w-full px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Badge Name"
                value={badgeForm.name}
                onChange={(e) => setBadgeForm({ ...badgeForm, name: e.target.value })}
                className="input-surface w-full px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Description"
                value={badgeForm.description}
                onChange={(e) => setBadgeForm({ ...badgeForm, description: e.target.value })}
                className="input-surface w-full px-3 py-2 text-xs"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                Create Badge
              </button>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch('/api/admin/badges', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ action: 'award_badge', ...awardForm }),
                });
                if (res.ok) notify('Badge awarded to user');
              }}
              className="card-surface p-4 space-y-3"
            >
              <h2 className="font-bold text-sm">Award Badge to User</h2>
              <select
                required
                value={awardForm.userId}
                onChange={(e) => setAwardForm({ ...awardForm, userId: e.target.value })}
                className="input-surface w-full px-3 py-2 text-xs"
              >
                <option value="">Select user...</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    @{u.profile?.username}
                  </option>
                ))}
              </select>
              <select
                required
                value={awardForm.badgeSlug}
                onChange={(e) => setAwardForm({ ...awardForm, badgeSlug: e.target.value })}
                className="input-surface w-full px-3 py-2 text-xs"
              >
                <option value="">Select badge...</option>
                {badges.map((b) => (
                  <option key={b.id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
                Award Badge
              </button>
            </form>
          </div>

          <div className="card-surface p-4 space-y-2">
            <h2 className="font-bold text-sm">Active Badges</h2>
            {badges.map((b) => (
              <div key={b.id} className="elevated-surface p-3 text-xs">
                <div className="font-bold">{b.name}</div>
                <div className="text-[var(--text-muted)]">{b.description}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 9. Platform Settings & Announcements */}
      {tab === 'settings' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await fetch('/api/admin/moderation', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'create_announcement', ...annForm }),
              });
              if (res.ok) {
                notify('Announcement published');
                setAnnForm({ title: '', body: '', severity: 'info' });
              }
            }}
            className="card-surface p-5 space-y-3 max-w-xl"
          >
            <h2 className="font-bold text-base flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-indigo-400" /> Publish Platform Announcement
            </h2>
            <input
              type="text"
              required
              placeholder="Announcement Title"
              value={annForm.title}
              onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
              className="input-surface w-full px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              required
              placeholder="Message to global community..."
              value={annForm.body}
              onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })}
              className="input-surface w-full px-3 py-2 text-xs"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
              Publish Banner
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {settingsRows.map((row) => (
              <SettingEditorCard
                key={row.key}
                settingKey={row.key}
                description={row.description}
                initialValue={JSON.stringify(row.value, null, 2)}
                canEdit={currentRole === 'admin'}
                onSave={handleUpdateSetting}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SettingEditorCard({
  settingKey,
  description,
  initialValue,
  canEdit,
  onSave,
}: {
  settingKey: string;
  description: string;
  initialValue: string;
  canEdit: boolean;
  onSave: (key: string, jsonText: string) => Promise<void>;
}) {
  const [text, setText] = useState(initialValue);
  return (
    <div className="card-surface p-4 space-y-2">
      <div className="font-bold text-sm font-mono">{settingKey}</div>
      <p className="text-xs text-[var(--text-muted)]">{description}</p>
      <textarea
        rows={6}
        disabled={!canEdit}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="input-surface w-full p-2.5 text-xs font-mono"
      />
      {canEdit && (
        <button
          type="button"
          onClick={() => void onSave(settingKey, text)}
          className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
        >
          Save {settingKey}
        </button>
      )}
    </div>
  );
}
