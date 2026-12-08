export const BRAND_NAME = 'GlobalQA';
export const BRAND_TAGLINE = 'One World. Unlimited Questions. Unlimited Answers.';
export const BRAND_DESCRIPTION =
  'A global community where anyone can ask any question or share any problem, and anyone with useful knowledge can contribute, earn reputation, and rise through global ranks.';

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB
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
  'application/pdf',
  'text/plain',
  'text/markdown',
] as const;
