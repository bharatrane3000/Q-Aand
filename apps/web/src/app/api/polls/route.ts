import { NextRequest, NextResponse } from 'next/server';
import { pollCreateSchema } from '@globalqa/shared';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET() {
  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from('polls')
      .select('*, options:poll_options(*), author:profiles!polls_author_id_fkey(*)')
      .order('created_at', { ascending: false })
      .limit(10);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ polls: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load polls' },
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
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const parsed = pollCreateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid poll payload' },
        { status: 400 }
      );
    }

    const { data: poll, error } = await supabase
      .from('polls')
      .insert({
        author_id: user.id,
        prompt: parsed.data.prompt,
        category_id: parsed.data.category_id,
      })
      .select()
      .single();

    if (error || !poll) {
      return NextResponse.json({ error: error?.message ?? 'Failed to create poll' }, { status: 400 });
    }

    const optionRows = parsed.data.options.map((label, idx) => ({
      poll_id: poll.id,
      label,
      sort_order: idx,
    }));

    const { data: options, error: optErr } = await supabase
      .from('poll_options')
      .insert(optionRows)
      .select();

    if (optErr) {
      return NextResponse.json({ error: optErr.message }, { status: 400 });
    }

    return NextResponse.json({ poll: { ...poll, options: options ?? [] } }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create poll' },
      { status: 500 }
    );
  }
}
