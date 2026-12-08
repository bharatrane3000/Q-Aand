import { NextRequest, NextResponse } from 'next/server';
import { voteSchema } from '@globalqa/shared';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const parsed = voteSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid vote payload' },
        { status: 400 }
      );
    }

    const { target_type, target_id, value } = parsed.data;

    if (value === 0) {
      const { error } = await supabase
        .from('votes')
        .delete()
        .eq('user_id', user.id)
        .eq('target_type', target_type)
        .eq('target_id', target_id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else {
      const { error } = await supabase.from('votes').upsert(
        {
          user_id: user.id,
          target_type,
          target_id,
          value,
        },
        { onConflict: 'user_id,target_type,target_id' }
      );
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const table =
      target_type === 'question' ? 'questions' : target_type === 'answer' ? 'answers' : 'comments';
    const { data: updatedTarget } = await supabase
      .from(table)
      .select('id, upvotes_count, vote_score')
      .eq('id', target_id)
      .maybeSingle();

    return NextResponse.json({ ok: true, target: updatedTarget });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Vote failed' },
      { status: 500 }
    );
  }
}
