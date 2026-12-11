import { NextRequest, NextResponse } from 'next/server';
import { resolveHttpActor } from '@/lib/local-backend/request-actor';
import { saveUploadedObject } from '@/lib/local-backend/storage';

export async function POST(request: NextRequest) {
  try {
    const actor = await resolveHttpActor(request);
    if (!actor.userId) {
      return NextResponse.json(
        { data: null, error: { message: 'Authentication required for file upload.' } },
        { status: 401 }
      );
    }

    const form = await request.formData();
    const bucket = String(form.get('bucket') ?? '');
    const objectPath = String(form.get('path') ?? '');
    const upsert = String(form.get('upsert') ?? 'false') === 'true';
    const contentTypeOverride = String(form.get('contentType') ?? '');
    const file = form.get('file');

    if (!(file instanceof Blob)) {
      return NextResponse.json(
        { data: null, error: { message: 'Missing uploaded file.' } },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const saved = saveUploadedObject({
      bucket,
      objectPath,
      bytes,
      contentType: contentTypeOverride || file.type || 'application/octet-stream',
      upsert,
      userId: actor.userId,
    });

    return NextResponse.json({ data: saved, error: null });
  } catch (err) {
    return NextResponse.json(
      { data: null, error: { message: err instanceof Error ? err.message : 'Upload failed' } },
      { status: 400 }
    );
  }
}
