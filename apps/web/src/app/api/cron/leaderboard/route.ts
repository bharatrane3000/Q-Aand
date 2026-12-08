import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const secret = process.env.CRON_SECRET;
    const authHeader = request.headers.get('authorization');
    if (!secret || authHeader !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'Unauthorized cron call' }, { status: 401 });
    }

    const admin = createAdminClient();
    const [w, m, a] = await Promise.all([
      admin.rpc('refresh_leaderboard_snapshots', { p_period: 'weekly' }),
      admin.rpc('refresh_leaderboard_snapshots', { p_period: 'monthly' }),
      admin.rpc('refresh_leaderboard_snapshots', { p_period: 'all_time' }),
    ]);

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
      { error: err instanceof Error ? err.message : 'Cron snapshot refresh failed' },
      { status: 500 }
    );
  }
}
