import { NextResponse } from 'next/server';
import { requireStaff } from '@/lib/admin-auth';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;
    const { adminClient } = guard;

    const [
      usersCount,
      questionsCount,
      answersCount,
      pendingReports,
      pendingExperts,
      pendingAppeals,
      recentLogs,
    ] = await Promise.all([
      adminClient.from('users').select('id', { count: 'exact', head: true }),
      adminClient.from('questions').select('id', { count: 'exact', head: true }).neq('status', 'removed'),
      adminClient.from('answers').select('id', { count: 'exact', head: true }).eq('is_removed', false),
      adminClient.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      adminClient.from('expert_applications').select('id', { count: 'exact', head: true }).in('status', ['pending', 'under_review']),
      adminClient.from('appeals').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      adminClient
        .from('moderation_logs')
        .select('*, actor:profiles!moderation_logs_actor_id_fkey(username, display_name)')
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    return NextResponse.json({
      analytics: {
        users: usersCount.count ?? 0,
        questions: questionsCount.count ?? 0,
        answers: answersCount.count ?? 0,
        pendingReports: pendingReports.count ?? 0,
        pendingExperts: pendingExperts.count ?? 0,
        pendingAppeals: pendingAppeals.count ?? 0,
      },
      recentLogs: recentLogs.data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load admin overview' },
      { status: 500 }
    );
  }
}
