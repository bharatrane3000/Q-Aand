import { NextRequest, NextResponse } from 'next/server';
import { createCommentSchema } from '@globalqa/shared';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { checkSlidingWindowRateLimit } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const rate = checkSlidingWindowRateLimit(`comment:${user.id}`, 60, 60 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Comment rate limit reached. Retry in ${rate.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const parsed = createCommentSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid comment' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('comments')
      .insert({
        ...parsed.data,
        author_id: user.id,
      })
      .select('*, author:profiles!comments_author_id_fkey(*)')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ comment: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create comment' },
      { status: 500 }
    );
  }
}
