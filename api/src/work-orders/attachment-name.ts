/** Recover UTF-8 bytes decoded as Latin-1 by multipart parsers or legacy uploads.
 * A fatal decoder and an exact byte round trip preserve valid Unicode/Latin-1 names.
 * Unrecoverable names are returned unchanged; no lossy replacement is allowed.
 */
export function normalizeAttachmentName(name: string): string {
  if (!/[\u0080-\u00ff]/u.test(name)) return name;
  const points = Array.from(name, (c) => c.codePointAt(0)!);
  if (points.some((n) => n > 255)) return name;
  const bytes = Uint8Array.from(points);
  try {
    const decoded = new TextDecoder('utf-8', {
      fatal: true,
      ignoreBOM: true,
    }).decode(bytes);
    const encoded = new TextEncoder().encode(decoded);
    if (
      encoded.length !== bytes.length ||
      !encoded.every((n, i) => n === bytes[i])
    )
      return name;
    return decoded;
  } catch {
    return name;
  }
}
