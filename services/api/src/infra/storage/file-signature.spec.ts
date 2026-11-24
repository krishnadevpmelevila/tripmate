import { sniffMimeType } from './file-signature.js';

describe('sniffMimeType', () => {
  it.each([
    [[0xff, 0xd8, 0xff, 0xe0, 0, 0x10], 'image/jpeg'],
    [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0], 'image/png'],
    [[...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBPVP8 ')], 'image/webp'],
    [[...Buffer.from('%PDF-1.7\n')], 'application/pdf'],
  ])('detects %s', (bytes, mime) => {
    expect(sniffMimeType(Buffer.from(bytes))).toBe(mime);
  });

  it.each([
    ['html disguised as pdf', Buffer.from('<html><script>')],
    ['svg', Buffer.from('<svg xmlns=')],
    ['zip', Buffer.from([0x50, 0x4b, 0x03, 0x04])],
    ['empty', Buffer.alloc(0)],
  ])('rejects %s', (_name, bytes) => {
    expect(sniffMimeType(bytes)).toBeNull();
  });
});
