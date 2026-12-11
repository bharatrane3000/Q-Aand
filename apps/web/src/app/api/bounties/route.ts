import { NextRequest, NextResponse } from 'next/server';
import { bountyAttachSchema } from '@globalqa/shared';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = bountyAttachSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid bounty request' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase.rpc('add_question_bounty', {
      p_question_id: parsed.data.question_id,
      p_coins: parsed.data.coins,
      p_actor_id: user.id,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ result: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to attach bounty' },
      { status: 500 }
    );
  }
}
