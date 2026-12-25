/**
 * Checks that an upload is a whole JPEG and removes everything that isn't the
 * picture. An iPhone photo carries the place it was taken (EXIF GPS), and can
 * carry more pictures after its end, each with its own metadata.
 *
 * Kept: what decoding needs (tables, frame, scans), JFIF (APP0), a colour
 * profile (APP2 "ICC_PROFILE") and Adobe's colour transform (APP14). Gone:
 * EXIF, XMP, IPTC, comments, every other application block and anything after
 * the end-of-image marker. No re-encoding: the pixels are the same.
 */
export interface CleanJpeg {
  data: Buffer;
  width: number;
  height: number;
}

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const COM = 0xfe;
const DHT = 0xc4;
const JPG = 0xc8;
const DAC = 0xcc;

const isFrame = (m: number) =>
  m >= 0xc0 && m <= 0xcf && m !== DHT && m !== JPG && m !== DAC;
const isRestart = (m: number) => m >= 0xd0 && m <= 0xd7;

/** null = not a JPEG we can keep: another format, damaged or cut short. */
export function cleanJpeg(bytes: Buffer): CleanJpeg | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) return null;
  const out: Buffer[] = [bytes.subarray(0, 2)];
  let size: { width: number; height: number } | null = null;
  let scanned = false;
  let at = 2;
  while (at < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    // Fill bytes may stand before a marker
    while (bytes[at + 1] === 0xff) at++;
    const marker = bytes[at + 1];
    if (marker === undefined) return null;
    if (marker === EOI) {
      if (!size || !scanned) return null;
      out.push(Buffer.from([0xff, EOI]));
      return { data: Buffer.concat(out), ...size };
    }
    // A second start, a marker without a length or a stray zero
    if (marker < 0xc0 || marker === SOI || isRestart(marker)) return null;
    if (at + 4 > bytes.length) return null;
    const length = bytes.readUInt16BE(at + 2);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    const body = bytes.subarray(at + 4, end);
    if (isFrame(marker)) {
      if (size || body.length < 6) return null;
      size = { height: body.readUInt16BE(1), width: body.readUInt16BE(3) };
      if (size.width === 0 || size.height === 0) return null;
    }
    if (keeps(marker, body)) out.push(bytes.subarray(at, end));
    at = end;
    if (marker === SOS) {
      if (!size) return null;
      const next = scanEnd(bytes, at);
      if (next === null) return null;
      out.push(bytes.subarray(at, next));
      scanned = true;
      at = next;
    }
  }
  return null;
}

function keeps(marker: number, body: Buffer): boolean {
  if (marker === COM) return false;
  if (marker < 0xe0 || marker > 0xef) return true;
  const named = (name: string) =>
    body.subarray(0, name.length).toString('latin1') === name;
  return (
    (marker === 0xe0 && named('JFIF\0')) ||
    (marker === 0xe2 && named('ICC_PROFILE\0')) ||
    (marker === 0xee && named('Adobe'))
  );
}

/** Where the marker after a scan's data begins; null = cut short. In the data
 * an 0xFF byte is followed by 0x00 or a restart marker. */
function scanEnd(bytes: Buffer, from: number): number | null {
  for (let i = from; ; i++) {
    i = bytes.indexOf(0xff, i);
    if (i === -1 || i + 1 >= bytes.length) return null;
    const next = bytes[i + 1];
    if (next !== 0x00 && next !== 0xff && !isRestart(next)) return i;
  }
}
