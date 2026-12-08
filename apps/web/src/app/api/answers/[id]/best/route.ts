import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { dispatchPushNotification } from '@/lib/push';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: answerId } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const { questionId } = (await request.json()) as { questionId: string };
    const { data, error } = await supabase.rpc('select_best_answer', {
      p_question_id: questionId,
      p_answer_id: answerId,
      p_actor_id: user.id,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const { data: ans } = await supabase
      .from('answers')
      .select('author_id')
      .eq('id', answerId)
      .maybeSingle();

    if (ans && ans.author_id !== user.id) {
      await dispatchPushNotification({
        recipientUserId: ans.author_id,
        title: 'Best Answer Selected (+50 pts)!',
        body: 'Your answer was marked as the Best Answer.',
        data: { questionId, answerId },
      });
    }

    return NextResponse.json({ result: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to select best answer' },
      { status: 500 }
    );
  }
}
