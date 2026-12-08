import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: answerId } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const { data, error } = await supabase.rpc('award_verified_helpful_bonus', {
      p_answer_id: answerId,
      p_marker_id: user.id,
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 403 });
    return NextResponse.json({ ok: Boolean(data) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to award verified helpful bonus' },
      { status: 500 }
    );
  }
}
