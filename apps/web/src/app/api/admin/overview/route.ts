import { NextResponse } from 'next/server';
import { isLocalBackendMode } from '@globalqa/supabase';
import { requireStaff } from '@/lib/admin-auth';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;
    const { adminClient } = guard;

    const [
      usersCount,
      expertsCount,
      questionsCount,
      solvedCount,
      answersCount,
      pendingReports,
      pendingExperts,
      pendingAppeals,
      activeAnnouncements,
      recentLogs,
      repLedgerRes,
      topCatsRes,
      allQCatRes,
      topUsersRes,
    ] = await Promise.all([
      adminClient.from('users').select('id', { count: 'exact', head: true }),
      adminClient
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('contribution_tier', 'verified_expert'),
      adminClient.from('questions').select('id', { count: 'exact', head: true }).neq('status', 'removed'),
      adminClient
        .from('questions')
        .select('id', { count: 'exact', head: true })
        .neq('status', 'removed')
        .eq('is_solved', true),
      adminClient.from('answers').select('id', { count: 'exact', head: true }).eq('is_removed', false),
      adminClient.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      adminClient
        .from('expert_applications')
        .select('id', { count: 'exact', head: true })
        .in('status', ['pending', 'under_review']),
      adminClient.from('appeals').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      adminClient.from('announcements').select('id', { count: 'exact', head: true }).eq('is_active', true),
      adminClient
        .from('moderation_logs')
        .select('*, actor:profiles!moderation_logs_actor_id_fkey(username, display_name)')
        .order('created_at', { ascending: false })
        .limit(60),
      adminClient
        .from('reputation_transactions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(40),
      adminClient
        .from('categories')
        .select('id, name, slug, color, question_count, is_active')
        .order('sort_order', { ascending: true }),
      adminClient
        .from('questions')
        .select('category_id')
        .neq('status', 'removed'),
      adminClient
        .from('profiles')
        .select('id, username, display_name, reputation_points, rank_level, contribution_tier')
        .order('reputation_points', { ascending: false })
        .limit(6),
    ]);

    const txRows = (repLedgerRes.data ?? []) as Array<Record<string, unknown>>;
    const txUserIds = Array.from(new Set(txRows.map((t) => String(t.user_id ?? '')).filter(Boolean)));
    const profileMap = new Map<string, { username: string; display_name: string }>();

    if (txUserIds.length > 0) {
      const { data: txProfiles } = await adminClient
        .from('profiles')
        .select('id, username, display_name')
        .in('id', txUserIds);
      for (const p of (txProfiles ?? []) as Array<{ id: string; username: string; display_name: string }>) {
        profileMap.set(p.id, { username: p.username, display_name: p.display_name });
      }
    }

    const reputationLedger = txRows.map((row) => ({
      ...row,
      user: profileMap.get(String(row.user_id ?? '')) ?? null,
    }));

    const catCounts = new Map<string, number>();
    for (const q of (allQCatRes.data ?? []) as Array<{ category_id?: string | null }>) {
      if (q.category_id) catCounts.set(q.category_id, (catCounts.get(q.category_id) ?? 0) + 1);
    }
    const topCategories = ((topCatsRes.data ?? []) as Array<{
      id: string;
      name: string;
      slug: string;
      color: string;
      question_count: number;
      is_active: boolean;
    }>)
      .map((c) => ({
        ...c,
        question_count: Math.max(c.question_count ?? 0, catCounts.get(c.id) ?? 0),
      }))
      .sort((a, b) => b.question_count - a.question_count)
      .slice(0, 8);

    return NextResponse.json({
      analytics: {
        users: usersCount.count ?? 0,
        verifiedExperts: expertsCount.count ?? 0,
        questions: questionsCount.count ?? 0,
        solvedQuestions: solvedCount.count ?? 0,
        answers: answersCount.count ?? 0,
        pendingReports: pendingReports.count ?? 0,
        pendingExperts: pendingExperts.count ?? 0,
        pendingAppeals: pendingAppeals.count ?? 0,
        activeAnnouncements: activeAnnouncements.count ?? 0,
      },
      recentLogs: recentLogs.data ?? [],
      reputationLedger,
      topCategories,
      topContributors: topUsersRes.data ?? [],
      runtime: {
        backendMode: isLocalBackendMode(process.env.NEXT_PUBLIC_BACKEND_MODE) ? 'local' : 'supabase',
        serviceRoleConfigured: guard.hasServiceRole,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load admin overview' },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;
    const { adminClient, actorId } = guard;

    const [w, m, a] = await Promise.all([
      adminClient.rpc('refresh_leaderboard_snapshots', { p_period: 'weekly' }),
      adminClient.rpc('refresh_leaderboard_snapshots', { p_period: 'monthly' }),
      adminClient.rpc('refresh_leaderboard_snapshots', { p_period: 'all_time' }),
    ]);

    const firstErr = w.error || m.error || a.error;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 400 });
    }

    await adminClient.from('moderation_logs').insert({
      actor_id: actorId,
      action: 'leaderboard_snapshots_refreshed',
      target_type: 'leaderboard_snapshots',
      reason: 'Manual staff refresh for weekly, monthly, and all_time periods',
    });

    return NextResponse.json({
      ok: true,
      snapshots: {
        weekly: w.data ?? 0,
        monthly: m.data ?? 0,
        all_time: a.data ?? 0,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to refresh leaderboard snapshots' },
      { status: 500 }
    );
  }
}
