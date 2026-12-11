import { describe, it, expect, vi, beforeEach } from 'vitest';
import { checkSlidingWindowRateLimit } from '../src/lib/rate-limit';
import { POST as aiAssistPost } from '../src/app/api/ai/assist/route';
import { GET as healthGet } from '../src/app/api/health/route';
import { buildZipArchive } from '../src/lib/zip-folder';
import { NextRequest } from 'next/server';

describe('Web API & Security Guards', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces sliding-window rate limits cleanly', () => {
    const key = `test-limit-${Date.now()}`;
    expect(checkSlidingWindowRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkSlidingWindowRateLimit(key, 2, 60_000).allowed).toBe(true);
    const blocked = checkSlidingWindowRateLimit(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it('returns healthy status on /api/health', async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.service).toBe('globalqa-web');
  });

  it('AI assist endpoint handles tag suggestion and clarity improvement with clear AI-Assisted label', async () => {
    const req = new NextRequest('http://localhost:3000/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'suggest_tags',
        title: 'How to optimize PostgreSQL indexes in Programming?',
        text: 'Looking for tips on GIN full-text indexing and query performance.',
      }),
    });

    const res = await aiAssistPost(req);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.label).toContain('AI-Assisted');
    expect(Array.isArray(data.suggestedTags)).toBe(true);
    expect(data.suggestedTags.length).toBeGreaterThan(0);
  });

  it('AI assist endpoint rejects invalid payloads via Zod validation', async () => {
    const req = new NextRequest('http://localhost:3000/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'unknown_action',
        text: 'a',
      }),
    });
    const res = await aiAssistPost(req);
    expect(res.status).toBe(400);
  });

  it('packages folders into a valid PKZIP archive with headers and entries', () => {
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const zipBytes = buildZipArchive([
      {
        path: 'my-app/README.md',
        bytes: encoder.encode('# Hello ZIP'),
        lastModified: 1700000000000,
      },
      {
        path: 'my-app/bin/app.apk',
        bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x01, 0x02]),
        lastModified: 1700000000000,
      },
    ]);

    const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
    // Local file header signature: 0x04034b50 ('PK\x03\x04')
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // End of central directory signature at last 22 bytes: 0x06054b50 ('PK\x05\x06')
    expect(view.getUint32(zipBytes.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(zipBytes.length - 14, true)).toBe(2);

    const text = decoder.decode(zipBytes);
    expect(text).toContain('my-app/README.md');
    expect(text).toContain('my-app/bin/app.apk');
    expect(text).toContain('# Hello ZIP');
  });
});
