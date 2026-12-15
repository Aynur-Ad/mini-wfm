import { describe, it, expect } from 'vitest';
import { normalizeAttachmentName } from './attachment-name.js';
describe('UTF-8 attachment names', () => {
  it.each([
    'Ekran görüntüsü 2026-12-11 102254.png',
    'ışık-İĞÜŞÖÇ-çözüm.pdf',
    'résumé.png',
    '東京.png',
    'saha-🚚.png',
    'fatura.pdf',
  ])('preserves valid Unicode: %s', (name) =>
    expect(normalizeAttachmentName(name)).toBe(name),
  );
  it.each([
    'Ekran görüntüsü 2026-12-11 102254.png',
    'ışık-İĞÜŞÖÇ-çözüm.pdf',
    'saha-🚚.png',
  ])('repairs actual UTF-8-as-Latin-1 bytes: %s', (name) => {
    const damaged = Buffer.from(name, 'utf8').toString('latin1');
    expect(normalizeAttachmentName(damaged)).toBe(name);
    expect(normalizeAttachmentName(normalizeAttachmentName(damaged))).toBe(
      name,
    );
  });
  it('preserves invalid UTF-8 instead of replacing characters', () => {
    expect(normalizeAttachmentName('café.png')).toBe('café.png');
    expect(normalizeAttachmentName('bad-Ã.png')).toBe('bad-Ã.png');
  });
});
