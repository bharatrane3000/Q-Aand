import { NextRequest, NextResponse } from 'next/server';
import { updateQuestionSchema } from '@globalqa/shared';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const json = await request.json();
    const parsed = updateQuestionSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid update payload' },
        { status: 400 }
      );
    }

    const { data: existingQ } = await supabase
      .from('questions')
      .select('status')
      .eq('id', id)
      .maybeSingle();

    if (existingQ?.status === 'removed') {
      const { data: actorRow } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      if (actorRow?.role !== 'admin' && actorRow?.role !== 'moderator') {
        return NextResponse.json(
          { error: 'Removed questions can only be restored by staff' },
          { status: 403 }
        );
      }
    }

    const updates: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.status === 'closed') {
      updates.closed_at = new Date().toISOString();
      updates.closed_by = user.id;
    } else if (parsed.data.status === 'open') {
      updates.closed_at = null;
      updates.closed_by = null;
      updates.closed_reason = null;
    } else if (parsed.data.status === 'solved') {
      updates.is_solved = true;
      updates.solved_at = new Date().toISOString();
    }

    const { data, error } = await supabase
      .from('questions')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ question: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update question' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const { error } = await supabase.from('questions').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete question' },
      { status: 500 }
    );
  }
}
