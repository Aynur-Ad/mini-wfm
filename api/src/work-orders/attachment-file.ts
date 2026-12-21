import { BadRequestException } from '@nestjs/common';
export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
export function attachmentMime(bytes: Uint8Array): string {
  const starts = (signature: number[]) =>
    signature.every((b, i) => bytes[i] === b);
  if (starts([0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return 'image/png';
  if (starts([0x25, 0x50, 0x44, 0x46])) return 'application/pdf';
  throw new BadRequestException('Desteklenmeyen dosya türü');
}
export function validateAttachment(buffer: Buffer) {
  if (buffer.length > MAX_ATTACHMENT_BYTES)
    throw new BadRequestException('Dosya en fazla 5 MB olabilir');
  return attachmentMime(buffer);
}
// RFC 5987 UTF-8 adı ve güvenli ASCII yedeği. Kullanıcı girdisi başlığa ham yazılmaz.
export function downloadDisposition(name: string): string {
  const clean =
    Array.from(name.replace(/[\\/]/g, '_'))
      .filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)
      .slice(0, 255)
      .join('') || 'dosya';
  const fallback = clean.replace(/[^a-zA-Z0-9._ -]/g, '_');
  const encoded = encodeURIComponent(clean).replace(
    /['()*]/g,
    (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
