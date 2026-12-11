import { NextRequest, NextResponse } from 'next/server';
import { categoryManageSchema } from '@globalqa/shared';
import { requireStaff } from '@/lib/admin-auth';

export async function GET() {
  try {
    const guard = await requireStaff(false);
    if (!guard.ok) return guard.response;

    const { data, error } = await guard.adminClient
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ categories: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to list categories' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const guard = await requireStaff(true);
    if (!guard.ok) return guard.response;

    const parsed = categoryManageSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? 'Invalid category data' },
        { status: 400 }
      );
    }

    const { data, error } = await guard.adminClient
      .from('categories')
      .insert(parsed.data)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await guard.adminClient.from('moderation_logs').insert({
      actor_id: guard.actorId,
      action: 'category_created',
      target_type: 'category',
      target_id: data.id,
      reason: parsed.data.name,
    });

    return NextResponse.json({ category: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create category' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const guard = await requireStaff(true);
    if (!guard.ok) return guard.response;

    const { id, ...rest } = (await request.json()) as { id: string } & Record<string, unknown>;
    const parsed = categoryManageSchema.partial().safeParse(rest);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid category update' }, { status: 400 });
    }

    const { data, error } = await guard.adminClient
      .from('categories')
      .update(parsed.data)
      .eq('id', id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ category: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update category' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const guard = await requireStaff(true);
    if (!guard.ok) return guard.response;

    const { id } = (await request.json()) as { id: string };
    const { error } = await guard.adminClient.from('categories').delete().eq('id', id);
    if (error) {
      return NextResponse.json(
        { error: 'Cannot delete a category that already contains questions. Deactivate it instead.' },
        { status: 400 }
      );
    }

    await guard.adminClient.from('moderation_logs').insert({
      actor_id: guard.actorId,
      action: 'category_deleted',
      target_type: 'category',
      target_id: id,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete category' },
      { status: 500 }
    );
  }
}
