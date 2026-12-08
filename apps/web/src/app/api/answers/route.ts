import { NextRequest, NextResponse } from 'next/server';
import { createAnswerSchema } from '@globalqa/shared';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { checkSlidingWindowRateLimit } from '@/lib/rate-limit';
import { dispatchPushNotification } from '@/lib/push';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const rate = checkSlidingWindowRateLimit(`ans:${user.id}`, 30, 60 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Fair-use limit reached. Retry in ${rate.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const json = await request.json();
    const parsed = createAnswerSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid answer payload' },
        { status: 400 }
      );
    }

    const { data: created, error } = await supabase
      .from('answers')
      .insert({
        question_id: parsed.data.question_id,
        author_id: user.id,
        body: parsed.data.body,
        code_snippets: parsed.data.code_snippets,
        attachments: parsed.data.attachments,
        language_code: parsed.data.language_code,
      })
      .select('*, author:profiles!answers_author_id_fkey(*)')
      .single();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message ?? 'Could not submit answer' },
        { status: 400 }
      );
    }

    // Dispatch Expo Push Notification if question owner has Android push tokens registered
    const { data: q } = await supabase
      .from('questions')
      .select('author_id, title')
      .eq('id', parsed.data.question_id)
      .maybeSingle();

    if (q && q.author_id !== user.id) {
      await dispatchPushNotification({
        recipientUserId: q.author_id,
        title: 'New Answer on Your Question',
        body: `Someone answered "${q.title.slice(0, 80)}"`,
        data: { questionId: parsed.data.question_id, answerId: created.id },
      });
    }

    return NextResponse.json({ answer: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to submit answer' },
      { status: 500 }
    );
  }
}
