'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Award,
  BadgeCheck,
  FolderCog,
  Gift,
  Loader2,
  RefreshCw,
  Scale,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { AdminActionModal, type ModalPromptConfig } from '@/components/admin/AdminActionModal';
import {
  AdminBadgesTab,
  AdminCategoriesTab,
  AdminReputationTab,
} from '@/components/admin/AdminCatalogTabs';
import {
  AdminContentTab,
  AdminExpertsTab,
  AdminReportsAppealsTab,
} from '@/components/admin/AdminModerationTabs';
import { AdminOverviewTab } from '@/components/admin/AdminOverviewTab';
import { AdminSettingsTab } from '@/components/admin/AdminSettingsTab';
import { AdminStoreTab } from '@/components/admin/AdminStoreTab';
import { AdminUsersTab } from '@/components/admin/AdminUsersTab';
import type {
  AdminAnswerRow,
  AdminAppealRow,
  AdminCommentRow,
  AdminQuestionRow,
  AdminStoreRedemptionRow,
  AdminTab,
  AdminUserRow,
  Announcement,
  Badge,
  Category,
  ExpertApplication,
  OverviewData,
  ReportItem,
  SettingRow,
} from '@/components/admin/types';
import type { StoreItem } from '@globalqa/shared';

export function AdminDashboardClient({ currentRole }: { currentRole: 'admin' | 'moderator' }) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshingSnapshots, setRefreshingSnapshots] = useState(false);

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [appeals, setAppeals] = useState<AdminAppealRow[]>([]);
  const [questions, setQuestions] = useState<AdminQuestionRow[]>([]);
  const [answers, setAnswers] = useState<AdminAnswerRow[]>([]);
  const [comments, setComments] = useState<AdminCommentRow[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [applications, setApplications] = useState<ExpertApplication[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [badges, setBadges] = useState<Badge[]>([]);
  const [settingsRows, setSettingsRows] = useState<SettingRow[]>([]);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [storeRedemptions, setStoreRedemptions] = useState<AdminStoreRedemptionRow[]>([]);

  const [preselectedRepUserId, setPreselectedRepUserId] = useState<string>('');
  const [modalConfig, setModalConfig] = useState<ModalPromptConfig | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const notify = useCallback((text: string) => {
    setErrorMsg('');
    setStatusMsg(text);
    setTimeout(() => setStatusMsg(''), 3500);
  }, []);

  const loadAll = useCallback(async () => {
    setErrorMsg('');
    try {
      const fetchJson = async (url: string) => {
        const res = await fetch(url);
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
      };

      const [ovR, usR, modR, expR, bdgR, stgR, catsR, stDataR] = await Promise.all([
        fetchJson('/api/admin/overview'),
        fetchJson('/api/admin/users'),
        fetchJson('/api/admin/moderation'),
        fetchJson('/api/admin/experts'),
        fetchJson('/api/admin/badges'),
        fetchJson('/api/admin/settings'),
        fetchJson('/api/admin/categories'),
        fetchJson('/api/admin/store'),
      ]);

      const firstErr = [ovR, usR, modR, expR, bdgR, stgR, catsR, stDataR].find(
        (r) => !r.ok || r.data?.error
      );
      if (firstErr) {
        setErrorMsg(String(firstErr.data?.error ?? `Admin API error (${firstErr.status})`));
      }

      const ov = ovR.data;
      const us = usR.data;
      const mod = modR.data;
      const exp = expR.data;
      const bdg = bdgR.data;
      const stg = stgR.data;
      const cats = catsR.data;
      const stData = stDataR.data;

      if (ov.analytics) setOverview(ov);
      if (us.users) setUsers(us.users);
      if (mod.reports) setReports(mod.reports);
      if (mod.appeals) setAppeals(mod.appeals);
      if (mod.questions) setQuestions(mod.questions);
      if (mod.answers) setAnswers(mod.answers);
      if (mod.comments) setComments(mod.comments);
      if (mod.announcements) setAnnouncements(mod.announcements);
      if (exp.applications) setApplications(exp.applications);
      if (bdg.badges) setBadges(bdg.badges);
      if (stg.settings) setSettingsRows(stg.settings);
      if (cats.categories) setCategories(cats.categories);
      if (stData.items) setStoreItems(stData.items);
      if (stData.redemptions) setStoreRedemptions(stData.redemptions);
    } catch {
      setErrorMsg('Failed to load admin dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const mutateApi = useCallback(
    async <T = Record<string, unknown>>(
      url: string,
      method: 'POST' | 'PATCH' | 'DELETE',
      payload: unknown,
      successText?: string
    ): Promise<{ ok: boolean; data: T }> => {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Request failed');
        return { ok: false, data };
      }
      if (successText) notify(successText);
      await loadAll();
      return { ok: true, data };
    },
    [loadAll, notify]
  );

  const handleRefreshSnapshots = async () => {
    setRefreshingSnapshots(true);
    try {
      await mutateApi(
        '/api/admin/overview',
        'POST',
        {},
        'Leaderboard snapshots refreshed (weekly, monthly, all-time)'
      );
    } finally {
      setRefreshingSnapshots(false);
    }
  };

  const pendingExpertsCount = overview?.analytics.pendingExperts ?? 0;
  const pendingModerationCount =
    (overview?.analytics.pendingReports ?? 0) + (overview?.analytics.pendingAppeals ?? 0);
  const pendingRedemptionsCount = storeRedemptions.filter((r) => r.status === 'pending').length;

  const tabs: Array<{ key: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }> = [
    { key: 'overview', label: 'Analytics & Audit Logs', icon: Activity },
    { key: 'users', label: 'Users & Moderators', icon: Users },
    { key: 'content', label: 'Questions, Answers & Comments', icon: Scale },
    { key: 'experts', label: 'Expert Verification', icon: BadgeCheck, count: pendingExpertsCount },
    { key: 'reports', label: 'Reports & Appeals', icon: ShieldAlert, count: pendingModerationCount },
    { key: 'categories', label: 'Categories', icon: FolderCog },
    { key: 'reputation', label: 'Reputation & Ledger', icon: Award },
    { key: 'badges', label: 'Badges', icon: Award },
    { key: 'store', label: 'Store & Redemptions', icon: Gift, count: pendingRedemptionsCount },
    { key: 'settings', label: 'Settings & Banners', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
            <ShieldAlert className="w-4 h-4" /> Protected Staff Console ({currentRole.toUpperCase()})
          </div>
          <h1 className="text-2xl font-bold">GlobalQA Admin &amp; Moderation Dashboard</h1>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:border-indigo-500/40 text-xs font-semibold transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Data</span>
        </button>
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
        {tabs.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                tab === item.key
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/45'
                  : 'bg-[var(--bg-secondary)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] leading-none font-bold">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {overview?.runtime?.serviceRoleConfigured === false && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200">
          Running in Admin Session RLS mode (<code className="text-amber-100">SUPABASE_SERVICE_ROLE_KEY</code> is not configured on the server). All dashboard views, categories, announcements, and content moderation work; add <code className="text-amber-100">SUPABASE_SERVICE_ROLE_KEY</code> to Vercel Environment Variables for reputation/coin grants, badge awarding, and expert review RPCs.
        </div>
      )}

      {loading && !overview ? (
        <div className="card-surface p-12 flex items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading staff console...</span>
        </div>
      ) : (
        <>
          {tab === 'overview' &&
            (overview ? (
              <AdminOverviewTab
                overview={overview}
                refreshingSnapshots={refreshingSnapshots}
                onRefreshSnapshots={handleRefreshSnapshots}
                onNavigateTab={setTab}
              />
            ) : (
              <div className="card-surface p-8 text-center text-sm text-[var(--text-muted)] space-y-3">
                <p>Unable to load analytics overview right now.</p>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
                >
                  Retry Loading Dashboard
                </button>
              </div>
            ))}

          {tab === 'users' && (
            <AdminUsersTab
              users={users}
              currentRole={currentRole}
              onSetRole={async (userId, role) => {
                await mutateApi(
                  '/api/admin/users',
                  'PATCH',
                  { action: 'set_role', userId, role },
                  `Role updated to ${role}`
                );
              }}
              onRequestStatusChange={(user, status) => {
                setModalConfig({
                  title: `${status === 'active' ? 'Activate' : status === 'suspended' ? 'Suspend' : 'Ban'} @${user.profile?.username ?? user.email}`,
                  description: `Account status will be set to "${status}" and recorded in moderation logs.`,
                  confirmLabel: `Confirm ${status}`,
                  tone: status === 'active' ? 'emerald' : status === 'suspended' ? 'amber' : 'rose',
                  defaultReason: status === 'active' ? 'Account reinstated' : 'Policy enforcement',
                  requireReason: status !== 'active',
                  showSuspendedUntil: status === 'suspended',
                  onConfirm: async ({ reason, suspendedUntil }) => {
                    await mutateApi(
                      '/api/admin/users',
                      'PATCH',
                      { action: 'set_status', userId: user.id, status, reason, suspendedUntil },
                      `User status updated to ${status}`
                    );
                  },
                });
              }}
              onQuickPenalty={(userId) => {
                setPreselectedRepUserId(userId);
                setTab('reputation');
              }}
            />
          )}

          {tab === 'content' && (
            <AdminContentTab
              questions={questions}
              answers={answers}
              comments={comments}
              onModerateContent={(targetType, targetId, remove) => {
                setModalConfig({
                  title: `${remove ? 'Remove' : 'Restore'} ${targetType}`,
                  description: `Confirm ${remove ? 'removing' : 'restoring'} this ${targetType} from public visibility.`,
                  confirmLabel: remove ? `Remove ${targetType}` : `Restore ${targetType}`,
                  tone: remove ? 'rose' : 'emerald',
                  defaultReason: remove ? 'Policy violation moderation' : 'Restored after review',
                  onConfirm: async ({ reason }) => {
                    await mutateApi(
                      '/api/admin/moderation',
                      'POST',
                      { action: 'moderate_content', targetType, targetId, remove, reason },
                      `${targetType} ${remove ? 'removed' : 'restored'}`
                    );
                  },
                });
              }}
              onToggleQuestionStatus={(q) => {
                const nextStatus = q.status === 'closed' ? 'open' : 'closed';
                setModalConfig({
                  title: `${nextStatus === 'closed' ? 'Close' : 'Reopen'} Question`,
                  description: q.title,
                  confirmLabel: nextStatus === 'closed' ? 'Close Question' : 'Reopen Question',
                  tone: nextStatus === 'closed' ? 'amber' : 'emerald',
                  defaultReason:
                    nextStatus === 'closed' ? 'Closed by staff moderation' : 'Reopened by staff',
                  onConfirm: async ({ reason }) => {
                    await mutateApi(
                      '/api/admin/moderation',
                      'POST',
                      { action: 'toggle_question_status', questionId: q.id, status: nextStatus, reason },
                      `Question ${nextStatus}`
                    );
                  },
                });
              }}
              onMarkAnswerHelpful={async (answerId) => {
                await mutateApi(
                  '/api/admin/moderation',
                  'POST',
                  { action: 'mark_answer_helpful', answerId },
                  'Verified Helpful bonus (+15 pts) evaluated'
                );
              }}
            />
          )}

          {tab === 'experts' && (
            <AdminExpertsTab
              applications={applications}
              onExpertDecision={(app, decision) => {
                setModalConfig({
                  title: `Expert Application: ${decision.replace(/_/g, ' ')}`,
                  description: `${app.full_legal_name} (@${app.applicant?.username ?? 'applicant'}) — ${app.headline}`,
                  confirmLabel: `Mark ${decision.replace(/_/g, ' ')}`,
                  tone:
                    decision === 'approved'
                      ? 'emerald'
                      : decision === 'rejected'
                        ? 'rose'
                        : decision === 'needs_more_info'
                          ? 'amber'
                          : 'indigo',
                  requireReason: decision === 'rejected' || decision === 'needs_more_info',
                  reasonPlaceholder: 'Notes visible to applicant in verification status & notification...',
                  onConfirm: async ({ reason }) => {
                    await mutateApi(
                      '/api/admin/experts',
                      'POST',
                      { applicationId: app.id, decision, notes: reason },
                      `Expert application marked ${decision.replace(/_/g, ' ')}`
                    );
                  },
                });
              }}
            />
          )}

          {tab === 'reports' && (
            <AdminReportsAppealsTab
              reports={reports}
              appeals={appeals}
              onResolveReport={(report, status) => {
                setModalConfig({
                  title: `Update Report (${status.replace(/_/g, ' ')})`,
                  description: `${report.target_type} report for "${report.reason}"`,
                  confirmLabel: 'Confirm Report Update',
                  tone: status === 'resolved_action_taken' ? 'emerald' : status === 'reviewing' ? 'amber' : 'indigo',
                  onConfirm: async ({ reason }) => {
                    await mutateApi(
                      '/api/admin/moderation',
                      'POST',
                      { action: 'resolve_report', reportId: report.id, status, resolutionNotes: reason },
                      'Report status updated'
                    );
                  },
                });
              }}
              onReviewAppeal={(appeal, decision) => {
                setModalConfig({
                  title: `${decision === 'approved' ? 'Approve Appeal & Reinstate' : 'Reject Appeal'}`,
                  description: `Appeal from @${appeal.appellant?.username ?? 'user'}`,
                  confirmLabel: decision === 'approved' ? 'Approve & Reinstate' : 'Reject Appeal',
                  tone: decision === 'approved' ? 'emerald' : 'rose',
                  onConfirm: async ({ reason }) => {
                    await mutateApi(
                      '/api/admin/moderation',
                      'POST',
                      { action: 'review_appeal', appealId: appeal.id, decision, notes: reason },
                      `Appeal ${decision}`
                    );
                  },
                });
              }}
            />
          )}

          {tab === 'categories' && (
            <AdminCategoriesTab
              categories={categories}
              canEdit={currentRole === 'admin'}
              onCreate={async (form) => {
                const { ok } = await mutateApi('/api/admin/categories', 'POST', form, 'Category created');
                return ok;
              }}
              onUpdate={async (id, patch) => {
                const { ok } = await mutateApi(
                  '/api/admin/categories',
                  'PATCH',
                  { id, ...patch },
                  'Category updated'
                );
                return ok;
              }}
              onDelete={async (id) => {
                await mutateApi('/api/admin/categories', 'DELETE', { id }, 'Category deleted');
              }}
            />
          )}

          {tab === 'reputation' && (
            <AdminReputationTab
              users={users}
              ledger={overview?.reputationLedger ?? []}
              canEdit={currentRole === 'admin'}
              selectedUserId={preselectedRepUserId}
              onApplyAdjustment={async (form) => {
                const { ok, data } = await mutateApi<{ newPoints?: number }>(
                  '/api/admin/users',
                  'PATCH',
                  { action: 'adjust_reputation', ...form }
                );
                if (ok) notify(`Reputation updated (new total: ${data.newPoints ?? 0} pts)`);
                return ok;
              }}
            />
          )}

          {tab === 'badges' && (
            <AdminBadgesTab
              badges={badges}
              users={users}
              canEdit={currentRole === 'admin'}
              onCreateBadge={async (form) => {
                const { ok } = await mutateApi('/api/admin/badges', 'POST', form, 'Badge created');
                return ok;
              }}
              onAwardBadge={async (form) => {
                const { ok, data } = await mutateApi<{ awarded?: boolean }>(
                  '/api/admin/badges',
                  'POST',
                  { action: 'award_badge', ...form }
                );
                if (ok) {
                  notify(data.awarded ? 'Badge awarded to user' : 'User already holds this badge');
                }
                return ok;
              }}
              onToggleBadgeActive={async (badge) => {
                await mutateApi(
                  '/api/admin/badges',
                  'PATCH',
                  { id: badge.id, is_active: !badge.is_active },
                  `Badge ${badge.is_active ? 'disabled' : 'enabled'}`
                );
              }}
            />
          )}

          {tab === 'store' && (
            <AdminStoreTab
              items={storeItems}
              redemptions={storeRedemptions}
              users={users}
              canEdit={currentRole === 'admin'}
              onReviewRedemption={async (payload) => {
                const { ok } = await mutateApi(
                  '/api/admin/store',
                  'PATCH',
                  { action: 'review_redemption', ...payload },
                  `Redemption marked ${payload.status}`
                );
                return ok;
              }}
              onCreateItem={async (payload) => {
                const { ok } = await mutateApi(
                  '/api/admin/store',
                  'POST',
                  { action: 'create_item', ...payload },
                  `Added store item "${payload.name}"`
                );
                return ok;
              }}
              onToggleItem={async (item) => {
                await mutateApi(
                  '/api/admin/store',
                  'PATCH',
                  { action: 'toggle_item', item_id: item.id, is_active: !item.is_active },
                  `${item.name} ${item.is_active ? 'paused' : 'activated'}`
                );
              }}
              onGrantCoins={async (payload) => {
                const { ok } = await mutateApi(
                  '/api/admin/store',
                  'POST',
                  { action: 'grant_coins', ...payload },
                  'Helper Coins updated'
                );
                return ok;
              }}
            />
          )}

          {tab === 'settings' && (
            <AdminSettingsTab
              settingsRows={settingsRows}
              announcements={announcements}
              canEdit={currentRole === 'admin'}
              onSaveSetting={async (key, value) => {
                const { ok } = await mutateApi(
                  '/api/admin/settings',
                  'PATCH',
                  { key, value },
                  `Saved ${key}`
                );
                return ok;
              }}
              onCreateAnnouncement={async (form) => {
                const { ok } = await mutateApi(
                  '/api/admin/moderation',
                  'POST',
                  { action: 'create_announcement', ...form },
                  'Announcement published'
                );
                return ok;
              }}
              onToggleAnnouncement={async (announcementId, isActive) => {
                await mutateApi(
                  '/api/admin/moderation',
                  'POST',
                  { action: 'toggle_announcement', announcementId, isActive },
                  isActive ? 'Announcement activated' : 'Announcement archived'
                );
              }}
              onDeleteAnnouncement={async (announcementId) => {
                await mutateApi(
                  '/api/admin/moderation',
                  'POST',
                  { action: 'delete_announcement', announcementId },
                  'Announcement deleted'
                );
              }}
            />
          )}
        </>
      )}

      <AdminActionModal config={modalConfig} onClose={() => setModalConfig(null)} />
    </div>
  );
}
