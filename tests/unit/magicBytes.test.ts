import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.SQLITE_DB_PATH = ':memory:';
});

import { validateFileMagicBytes } from '../../server.ts';

describe('server — validateFileMagicBytes upload security', () => {
  it('accepts authentic JPEG, PNG, WebP, and PDF headers', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'binary');
    const pdf = Buffer.from('%PDF-1.7\n%test', 'ascii');

    expect(validateFileMagicBytes(jpeg, 'image/jpeg')).toBe(true);
    expect(validateFileMagicBytes(jpeg, 'image/jpg')).toBe(true);
    expect(validateFileMagicBytes(png, 'image/png')).toBe(true);
    expect(validateFileMagicBytes(webp, 'image/webp')).toBe(true);
    expect(validateFileMagicBytes(pdf, 'application/pdf')).toBe(true);
  });

  it('rejects spoofed MIME types, HTML/script payloads, truncated buffers, and unknown types', () => {
    const scriptPayload = Buffer.from('<script>alert(1)</script>', 'utf8');
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    const shortWebp = Buffer.from('RIFF1234', 'ascii');

    expect(validateFileMagicBytes(scriptPayload, 'image/jpeg')).toBe(false);
    expect(validateFileMagicBytes(scriptPayload, 'application/pdf')).toBe(false);
    expect(validateFileMagicBytes(png, 'image/jpeg')).toBe(false);
    expect(validateFileMagicBytes(shortWebp, 'image/webp')).toBe(false);
    expect(validateFileMagicBytes(Buffer.from([0xff, 0xd8]), 'image/jpeg')).toBe(false);
    expect(validateFileMagicBytes(png, 'image/svg+xml')).toBe(false);
  });
});
