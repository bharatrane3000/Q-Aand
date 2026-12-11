import { NextRequest, NextResponse } from 'next/server';
import type { LocalQueryRequest } from '@globalqa/supabase';
import { executeLocalQuery } from '@/lib/local-backend/query-executor';
import { resolveHttpActor } from '@/lib/local-backend/request-actor';

export async function POST(request: NextRequest) {
  try {
    const actor = await resolveHttpActor(request);
    const body = (await request.json()) as LocalQueryRequest;
    const result = await executeLocalQuery({ userId: actor.userId, isAdmin: false }, body);
    const status = result.error ? 400 : 200;
    return NextResponse.json(result, { status });
  } catch (err) {
    return NextResponse.json(
      {
        data: null,
        error: { message: err instanceof Error ? err.message : 'Local query error' },
        count: null,
      },
      { status: 500 }
    );
  }
}
