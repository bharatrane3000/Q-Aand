import {
  inferAttachmentMimeType,
  validateUploadFile,
  type AttachmentMeta,
} from '@globalqa/shared';
import { createWebBrowserClient } from '@/lib/supabase/client';
import { packageFolderAsZipFile } from '@/lib/zip-folder';

export async function uploadAttachmentFiles(params: {
  files: File[];
  bucket: 'question-attachments' | 'answer-attachments';
  userId: string;
  remainingSlots: number;
}): Promise<{ uploaded: AttachmentMeta[]; error: string | null }> {
  const { files, bucket, userId, remainingSlots } = params;
  if (files.length === 0) return { uploaded: [], error: null };
  if (remainingSlots <= 0) {
    return { uploaded: [], error: 'Maximum 10 attachments reached.' };
  }

  const selected = files.slice(0, remainingSlots);
  const supabase = createWebBrowserClient();
  const uploaded: AttachmentMeta[] = [];

  for (const file of selected) {
    const mimeType = inferAttachmentMimeType(file.name, file.type);
    const check = validateUploadFile({ name: file.name, type: mimeType, size: file.size }, 'attachment');
    if (!check.valid) {
      return { uploaded, error: check.error };
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'attachment.bin';
    const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${safeName}`;
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, file, { contentType: mimeType, upsert: false });

    if (error) {
      return { uploaded, error: error.message };
    }

    const { data: pub } = supabase.storage.from(bucket).getPublicUrl(path);
    uploaded.push({
      name: file.name,
      url: pub.publicUrl,
      path,
      mimeType,
      size: file.size,
    });
  }

  return { uploaded, error: null };
}

export async function uploadFolderAsZip(params: {
  files: File[];
  bucket: 'question-attachments' | 'answer-attachments';
  userId: string;
  remainingSlots: number;
}): Promise<{ uploaded: AttachmentMeta[]; error: string | null }> {
  if (params.remainingSlots <= 0) {
    return { uploaded: [], error: 'Maximum 10 attachments reached.' };
  }
  const zipFile = await packageFolderAsZipFile(params.files);
  return uploadAttachmentFiles({
    files: [zipFile],
    bucket: params.bucket,
    userId: params.userId,
    remainingSlots: params.remainingSlots,
  });
}
