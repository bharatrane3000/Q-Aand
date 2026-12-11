import fs from 'node:fs';
import path from 'node:path';
import { getLocalDataDir } from './db';

export interface BucketRule {
  isPublic: boolean;
  maxBytes: number;
  allowedMimes: string[] | null;
}

export const STORAGE_BUCKETS: Record<string, BucketRule> = {
  avatars: {
    isPublic: true,
    maxBytes: 2 * 1024 * 1024,
    allowedMimes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  },
  'question-attachments': {
    isPublic: true,
    maxBytes: 50 * 1024 * 1024,
    allowedMimes: null, // All formats permitted up to 50MB
  },
  'answer-attachments': {
    isPublic: true,
    maxBytes: 50 * 1024 * 1024,
    allowedMimes: null, // All formats permitted up to 50MB
  },
  'expert-credentials': {
    isPublic: false,
    maxBytes: 10 * 1024 * 1024,
    allowedMimes: ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'],
  },
};

const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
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
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

const SAFE_INLINE_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.pdf',
  '.txt',
  '.md',
]);

export function resolveSafeObjectPath(bucket: string, relPath: string): {
  absPath: string;
  cleanRel: string;
  rule: BucketRule;
} {
  const rule = STORAGE_BUCKETS[bucket];
  if (!rule) {
    throw new Error(`Unknown storage bucket: ${bucket}`);
  }
  const cleanRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) {
    throw new Error('Invalid storage object path.');
  }

  const bucketDir = path.resolve(getLocalDataDir(), 'uploads', bucket);
  fs.mkdirSync(bucketDir, { recursive: true });
  const absPath = path.resolve(bucketDir, cleanRel);
  if (absPath !== bucketDir && !absPath.startsWith(bucketDir + path.sep)) {
    throw new Error('Path traversal blocked.');
  }
  return { absPath, cleanRel, rule };
}

export function saveUploadedObject(params: {
  bucket: string;
  objectPath: string;
  bytes: Uint8Array;
  contentType: string;
  upsert: boolean;
  userId: string;
}): { path: string } {
  const { absPath, cleanRel, rule } = resolveSafeObjectPath(params.bucket, params.objectPath);

  const firstFolder = cleanRel.split('/')[0];
  if (firstFolder !== params.userId) {
    throw new Error('Uploads must reside inside your own user folder.');
  }
  if (params.bytes.byteLength <= 0 || params.bytes.byteLength > rule.maxBytes) {
    throw new Error(`File must be between 1 byte and ${Math.round(rule.maxBytes / (1024 * 1024))}MB.`);
  }

  const normalizedMime = params.contentType.split(';')[0].trim().toLowerCase();
  if (
    rule.allowedMimes !== null &&
    normalizedMime &&
    normalizedMime !== 'application/octet-stream' &&
    !rule.allowedMimes.includes(normalizedMime)
  ) {
    throw new Error(`Unsupported file type (${normalizedMime}) for bucket ${params.bucket}.`);
  }

  if (!params.upsert && fs.existsSync(absPath)) {
    throw new Error('A file already exists at this path.');
  }

  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, params.bytes);
  return { path: cleanRel };
}

export function readStoredObject(bucket: string, objectPath: string): {
  bytes: Buffer;
  contentType: string;
  rule: BucketRule;
  cleanRel: string;
  filename: string;
  isSafeInline: boolean;
} | null {
  const { absPath, cleanRel, rule } = resolveSafeObjectPath(bucket, objectPath);
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    return null;
  }
  const ext = path.extname(absPath).toLowerCase();
  return {
    bytes: fs.readFileSync(absPath),
    contentType: EXT_TO_MIME[ext] ?? 'application/octet-stream',
    rule,
    cleanRel,
    filename: path.basename(absPath),
    isSafeInline: SAFE_INLINE_EXTS.has(ext),
  };
}
