import { NextRequest, NextResponse } from 'next/server';
import { executeLocalRpc } from '@/lib/local-backend/query-executor';
import { resolveHttpActor } from '@/lib/local-backend/request-actor';

export async function POST(request: NextRequest) {
  try {
    const actor = await resolveHttpActor(request);
    const body = (await request.json()) as { fn: string; params?: Record<string, unknown> };
    const result = await executeLocalRpc(
      { userId: actor.userId, isAdmin: false },
      body.fn,
      body.params ?? {}
    );
    return NextResponse.json(result, { status: result.error ? 400 : 200 });
  } catch (err) {
    return NextResponse.json(
      { data: null, error: { message: err instanceof Error ? err.message : 'Local RPC error' } },
      { status: 500 }
    );
  }
}
