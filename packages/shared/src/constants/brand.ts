export const BRAND_NAME = 'GlobalQA';
export const BRAND_TAGLINE = 'One World. Unlimited Questions. Unlimited Answers.';
export const BRAND_DESCRIPTION =
  'A global community where anyone can ask any question or share any problem, and anyone with useful knowledge can contribute, earn reputation, and rise through global ranks.';

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024; // 50 MB (supports APK, PPT, Word, archives, software, folders)
export const MAX_CREDENTIAL_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.android.package-archive',
  'application/zip',
  'application/x-zip-compressed',
  'application/x-rar-compressed',
  'application/vnd.rar',
  'application/x-7z-compressed',
  'application/x-tar',
  'application/gzip',
  'application/x-msdownload',
  'application/x-msi',
  'application/octet-stream',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
] as const;

const EXTENSION_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.json': 'application/json',
  '.apk': 'application/vnd.android.package-archive',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed',
  '.tar': 'application/x-tar',
  '.gz': 'application/gzip',
  '.exe': 'application/x-msdownload',
  '.msi': 'application/x-msi',
  '.dmg': 'application/x-apple-diskimage',
  '.deb': 'application/vnd.debian.binary-package',
};

export function inferAttachmentMimeType(filename: string, reportedType?: string | null): string {
  const cleanReported = ((reportedType ?? '').split(';')[0] ?? '').trim().toLowerCase();
  if (cleanReported && cleanReported !== 'application/octet-stream') {
    return cleanReported;
  }
  const dot = filename.lastIndexOf('.');
  if (dot >= 0) {
    const ext = filename.slice(dot).toLowerCase();
    const mapped = EXTENSION_TO_MIME[ext];
    if (mapped) {
      return mapped;
    }
  }
  return cleanReported || 'application/octet-stream';
}
