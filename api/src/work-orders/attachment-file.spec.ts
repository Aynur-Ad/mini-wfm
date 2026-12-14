import { describe, it, expect } from 'vitest';
import {
  attachmentMime,
  validateAttachment,
  downloadDisposition,
  MAX_ATTACHMENT_BYTES,
} from './attachment-file.js';
describe('MWFM-62 dosya doğrulama', () => {
  it.each([
    [[255, 216, 255], 'image/jpeg'],
    [[137, 80, 78, 71, 13, 10, 26, 10], 'image/png'],
    [[37, 80, 68, 70], 'application/pdf'],
  ])('imza: %j', (bytes, mime) =>
    expect(attachmentMime(Uint8Array.from(bytes as number[]))).toBe(mime),
  );
  it.each([[], [77, 90], [137, 80], [37, 80, 68], [97, 98]])(
    'desteklenmeyen imza %j',
    (...bytes) =>
      expect(() => attachmentMime(Uint8Array.from(bytes as number[]))).toThrow(
        'Desteklenmeyen dosya türü',
      ),
  );
  it('tam 5 MB kabul, fazlası 400', () => {
    const bytes = Buffer.alloc(MAX_ATTACHMENT_BYTES);
    bytes.set([37, 80, 68, 70]);
    expect(validateAttachment(bytes)).toBe('application/pdf');
    expect(() =>
      validateAttachment(Buffer.alloc(MAX_ATTACHMENT_BYTES + 1)),
    ).toThrow('Dosya en fazla 5 MB olabilir');
  });
  it('dosya adı header ve yol enjekte edemez', () => {
    const header = downloadDisposition('../../fatura"\r\nX-Evil: yes.pdf');
    expect(header).not.toMatch(/[\r\n]/);
    expect(header).toContain('filename*=UTF-8');
    expect(header).not.toContain('filename="../../');
  });
  it('Türkçe indirme adı UTF-8 korunur', () =>
    expect(downloadDisposition('iş emri.pdf')).toContain('i%C5%9F%20emri.pdf'));
});
