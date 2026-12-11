import { NextRequest, NextResponse } from 'next/server';
import { buildQuestionSlug, createQuestionSchema, slugify } from '@globalqa/shared';
import { fetchQuestionsFeed, type FeedSort } from '@globalqa/supabase';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { checkSlidingWindowRateLimit } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const params = request.nextUrl.searchParams;
    const sort = (params.get('sort') as FeedSort) || 'latest';
    const categorySlug = params.get('category') || undefined;
    const search = params.get('q') || undefined;
    const limit = Math.min(50, Math.max(1, Number(params.get('limit') || 20)));
    const offset = Math.max(0, Number(params.get('offset') || 0));

    const questions = await fetchQuestionsFeed(supabase, {
      sort,
      categorySlug,
      search,
      limit,
      offset,
    });
    return NextResponse.json({ questions });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load questions' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const rate = checkSlidingWindowRateLimit(`ask:${user.id}`, 10, 60 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Fair-use limit reached. Retry in ${rate.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = createQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid question input' },
        { status: 400 }
      );
    }

    const {
      title,
      body: description,
      category_id,
      tags,
      attachments,
      language_code,
      is_ai_assisted,
      bounty_coins = 0,
    } = parsed.data;

    if (bounty_coins > 0) {
      const { data: prof } = await supabase
        .from('profiles')
        .select('coin_balance')
        .eq('id', user.id)
        .maybeSingle();
      const bal = Number(prof?.coin_balance ?? 0);
      if (bal < bounty_coins) {
        return NextResponse.json(
          { error: `Insufficient Helper Coins for bounty (have ${bal}, need ${bounty_coins})` },
          { status: 400 }
        );
      }
    }

    const { data: created, error: qError } = await supabase
      .from('questions')
      .insert({
        author_id: user.id,
        category_id,
        title,
        slug: buildQuestionSlug(title),
        body: description,
        attachments,
        language_code,
        is_ai_assisted,
      })
      .select()
      .single();

    if (qError || !created) {
      return NextResponse.json(
        { error: qError?.message ?? 'Could not create question' },
        { status: 400 }
      );
    }

    // Link tags
    for (const rawTag of tags) {
      const cleanName = rawTag.trim();
      const tagSlug = slugify(cleanName);
      if (!tagSlug) continue;

      let { data: tagRow } = await supabase
        .from('tags')
        .select('id')
        .eq('slug', tagSlug)
        .maybeSingle();

      if (!tagRow) {
        const { data: insertedTag } = await supabase
          .from('tags')
          .insert({ name: cleanName, slug: tagSlug })
          .select('id')
          .maybeSingle();
        tagRow = insertedTag;
        if (!tagRow) {
          const { data: refetched } = await supabase
            .from('tags')
            .select('id')
            .eq('slug', tagSlug)
            .maybeSingle();
          tagRow = refetched;
        }
      }

      if (tagRow) {
        await supabase
          .from('question_tags')
          .insert({ question_id: created.id, tag_id: tagRow.id });
      }
    }

    if (bounty_coins > 0) {
      const { data: bountyRes, error: bountyErr } = await supabase.rpc('add_question_bounty', {
        p_question_id: created.id,
        p_coins: bounty_coins,
        p_actor_id: user.id,
      });
      if (!bountyErr && bountyRes && typeof bountyRes === 'object') {
        created.bounty_coins = (bountyRes as { bounty_coins?: number }).bounty_coins ?? bounty_coins;
      }
    }

    return NextResponse.json({ question: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create question' },
      { status: 500 }
    );
  }
}
