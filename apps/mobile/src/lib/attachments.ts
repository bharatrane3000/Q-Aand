import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
  inferAttachmentMimeType,
  validateUploadFile,
  type AttachmentMeta,
} from '@globalqa/shared';
import { supabase } from './supabase';

export type AttachmentBucket = 'question-attachments' | 'answer-attachments';

export const MAX_ATTACHMENTS_PER_POST = 10;

export function resolveAttachmentUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('/')) {
    const baseUrl = (process.env.EXPO_PUBLIC_WEB_API_URL ?? 'http://localhost:3000').replace(
      /\/$/,
      ''
    );
    return `${baseUrl}${url}`;
  }
  return url;
}

export function getFileExtensionBadge(filename: string): string {
  const parts = filename.split('.');
  if (parts.length < 2) return 'FILE';
  const ext = parts[parts.length - 1]?.trim().toUpperCase() ?? '';
  return ext ? ext.slice(0, 6) : 'FILE';
}

async function uploadPickedAsset(params: {
  userId: string;
  bucket: AttachmentBucket;
  uri: string;
  name: string;
  reportedMimeType?: string | null;
  reportedSize?: number | null;
}): Promise<AttachmentMeta> {
  const response = await fetch(params.uri);
  const blob = await response.blob();

  const filename = params.name.trim() || 'attachment';
  const mimeType = inferAttachmentMimeType(filename, params.reportedMimeType ?? blob.type);
  const size =
    typeof params.reportedSize === 'number' && params.reportedSize > 0
      ? params.reportedSize
      : blob.size || 1024;

  const check = validateUploadFile({ size, type: mimeType, name: filename }, 'attachment');
  if (!check.valid) {
    throw new Error(check.error ?? `${filename} could not be attached.`);
  }

  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_') || 'attachment';
  const suffix = Math.random().toString(36).slice(2, 7);
  const path = `${params.userId}/${Date.now()}-${suffix}-${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(params.bucket)
    .upload(path, blob, { contentType: mimeType });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data: pub } = supabase.storage.from(params.bucket).getPublicUrl(path);
  return {
    name: filename,
    url: pub.publicUrl,
    path,
    mimeType,
    size,
  };
}

export async function pickAndUploadDocuments(params: {
  userId: string;
  bucket: AttachmentBucket;
  currentCount: number;
  maxCount?: number;
}): Promise<{ uploaded: AttachmentMeta[]; errors: string[] }> {
  const limit = params.maxCount ?? MAX_ATTACHMENTS_PER_POST;
  if (params.currentCount >= limit) {
    return { uploaded: [], errors: [`Maximum ${limit} attachments allowed per post.`] };
  }

  const result = await DocumentPicker.getDocumentAsync({
    type: '*/*',
    multiple: true,
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { uploaded: [], errors: [] };
  }

  const remaining = limit - params.currentCount;
  const selected = result.assets.slice(0, remaining);
  const uploaded: AttachmentMeta[] = [];
  const errors: string[] = [];

  if (result.assets.length > remaining) {
    errors.push(`Only ${remaining} more attachment(s) can be added (limit ${limit}).`);
  }

  for (const asset of selected) {
    try {
      const meta = await uploadPickedAsset({
        userId: params.userId,
        bucket: params.bucket,
        uri: asset.uri,
        name: asset.name ?? 'attachment',
        reportedMimeType: asset.mimeType,
        reportedSize: asset.size,
      });
      uploaded.push(meta);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Upload failed.');
    }
  }

  return { uploaded, errors };
}

export async function pickAndUploadImage(params: {
  userId: string;
  bucket: AttachmentBucket;
  currentCount: number;
  maxCount?: number;
}): Promise<{ uploaded: AttachmentMeta | null; error: string | null }> {
  const limit = params.maxCount ?? MAX_ATTACHMENTS_PER_POST;
  if (params.currentCount >= limit) {
    return { uploaded: null, error: `Maximum ${limit} attachments allowed per post.` };
  }

  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    return { uploaded: null, error: 'Media library permission is required.' };
  }

  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
  });

  if (picked.canceled || !picked.assets[0]) {
    return { uploaded: null, error: null };
  }

  const asset = picked.assets[0];
  try {
    const meta = await uploadPickedAsset({
      userId: params.userId,
      bucket: params.bucket,
      uri: asset.uri,
      name: asset.fileName ?? 'image.jpg',
      reportedMimeType: asset.mimeType ?? 'image/jpeg',
      reportedSize: asset.fileSize,
    });
    return { uploaded: meta, error: null };
  } catch (err) {
    return { uploaded: null, error: err instanceof Error ? err.message : 'Image upload failed.' };
  }
}
