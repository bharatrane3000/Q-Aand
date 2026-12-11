import { NextRequest, NextResponse } from 'next/server';
import { runAsActor } from '@/lib/local-backend/db';
import { resolveHttpActor } from '@/lib/local-backend/request-actor';
import { readStoredObject } from '@/lib/local-backend/storage';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ bucket: string; path: string[] }> }
) {
  try {
    const { bucket, path: segments } = await context.params;
    const relPath = (segments ?? []).map((s) => decodeURIComponent(s)).join('/');
    const obj = readStoredObject(bucket, relPath);
    if (!obj) {
      return NextResponse.json({ error: 'Object not found' }, { status: 404 });
    }

    if (!obj.rule.isPublic) {
      const actor = await resolveHttpActor(request);
      if (!actor.userId) {
        return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
      }
      const ownerId = obj.cleanRel.split('/')[0];
      if (ownerId !== actor.userId) {
        const isStaff = await runAsActor({ userId: null, isAdmin: true }, async (tx) => {
          const res = await tx.query<{ role: string }>(
            'SELECT role FROM public.users WHERE id = $1',
            [actor.userId]
          );
          return res.rows[0]?.role === 'admin' || res.rows[0]?.role === 'moderator';
        });
        if (!isStaff) {
          return NextResponse.json({ error: 'Access denied' }, { status: 403 });
        }
      }
    }

    const safeFilename = obj.filename.replace(/["\\\r\n]/g, '_');
    const disposition = obj.isSafeInline ? 'inline' : `attachment; filename="${safeFilename}"`;

    return new NextResponse(new Uint8Array(obj.bytes), {
      status: 200,
      headers: {
        'Content-Type': obj.contentType,
        'Content-Disposition': disposition,
        'Cache-Control': obj.rule.isPublic ? 'public, max-age=60, must-revalidate' : 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to serve file' },
      { status: 400 }
    );
  }
}
