import { PAPER_MAX_BYTES, PAPER_MAX_EDGE, PAPER_THUMB_EDGE, PAPER_THUMB_MAX_BYTES, paperSizeFits } from "@biblestdy/shared";

/**
 * A photo made ready to send: turned upright, sized to what the reader takes,
 * JPEG, and nothing in it but the picture. A phone's photo says where and
 * when it was taken; that never leaves the device (the API strips it again).
 */
export interface PreparedImage {
  jpeg: Blob;
  width: number;
  height: number;
}

/** The browser can't open this file as a picture (HEIC outside Safari, a PDF). */
export class UndecodableImage extends Error {
  constructor() {
    super("not a picture this browser can open");
    this.name = "UndecodableImage";
  }
}

/** The largest size within the reader's limits, same shape, never enlarged. */
export function fitSize(width: number, height: number): { width: number; height: number } {
  const long = Math.max(width, height);
  const at = (edge: number) => ({
    width: Math.max(1, Math.round((width / long) * edge)),
    height: Math.max(1, Math.round((height / long) * edge)),
  });
  let edge = Math.min(long, PAPER_MAX_EDGE);
  while (edge > 1 && !paperSizeFits(at(edge).width, at(edge).height)) edge--;
  return at(edge);
}

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const ICC = "ICC_PROFILE\0";

/** Markers that stand alone, without a length: RST0–7, TEM. */
const standalone = (marker: number) => (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01;

/** What the picture needs: every segment but the APPn and COM ones, which
 * hold place, time, camera, thumbnails and captions. JFIF (APP0), the colour
 * profile (APP2) and Adobe's colour flag (APP14) stay. */
function needed(marker: number, body: Uint8Array): boolean {
  if (marker === 0xfe) return false;
  if (marker < 0xe0 || marker > 0xef) return true;
  if (marker === 0xe0 || marker === 0xee) return true;
  return marker === 0xe2 && String.fromCharCode(...body.subarray(0, ICC.length)) === ICC;
}

/** The JPEG without its metadata, and without anything after the picture's
 * end (phones append a second picture there, with its own). Throws on bytes
 * that are no JPEG: never sent on unchecked. */
export function stripMetadata(jpeg: Uint8Array): Uint8Array<ArrayBuffer> {
  if (jpeg[0] !== 0xff || jpeg[1] !== SOI) throw new UndecodableImage();
  const kept: Uint8Array[] = [jpeg.subarray(0, 2)];
  let at = 2;
  while (at < jpeg.length) {
    if (jpeg[at] !== 0xff) throw new UndecodableImage();
    const marker = jpeg[at + 1];
    if (marker === undefined) throw new UndecodableImage();
    if (marker === 0xff) {
      at++; // fill byte
      continue;
    }
    if (marker === EOI) {
      kept.push(jpeg.subarray(at, at + 2));
      return join(kept);
    }
    if (standalone(marker)) {
      kept.push(jpeg.subarray(at, at + 2));
      at += 2;
      continue;
    }
    const length = (jpeg[at + 2]! << 8) | jpeg[at + 3]!;
    let end = at + 2 + length;
    if (!(length >= 2) || end > jpeg.length) throw new UndecodableImage();
    const segment = jpeg.subarray(at + 4, end);
    // The picture's data follows its header, up to the next real marker
    if (marker === SOS)
      while (end < jpeg.length && !(jpeg[end] === 0xff && jpeg[end + 1] !== 0 && !standalone(jpeg[end + 1]!))) end++;
    if (needed(marker, segment)) kept.push(jpeg.subarray(at, end));
    at = end;
  }
  throw new UndecodableImage(); // cut off before its end
}

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Decoded upright: browsers apply the photo's own rotation to an <img>. */
async function decode(file: Blob): Promise<{ img: HTMLImageElement; done: () => void }> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  const done = () => URL.revokeObjectURL(url);
  try {
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new UndecodableImage();
  } catch {
    done();
    throw new UndecodableImage();
  }
  return { img, done };
}

const encode = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new UndecodableImage())), "image/jpeg", quality),
  );

/** The page small, for a note's row; null = this browser couldn't, and the
 * photo stands in for it. */
export async function thumbOf(jpeg: Blob): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  try {
    const { img, done } = await decode(jpeg);
    try {
      const scale = Math.min(1, PAPER_THUMB_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const thumb = await encode(canvas, 0.75);
      return thumb.size <= PAPER_THUMB_MAX_BYTES ? thumb : null;
    } finally {
      done();
    }
  } catch {
    return null;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

/** `quarterTurns`: clockwise, on top of the photo's own rotation. */
export async function prepareImage(file: Blob, quarterTurns = 0): Promise<PreparedImage> {
  const { img, done } = await decode(file);
  const canvas = document.createElement("canvas");
  try {
    const { width, height } = fitSize(img.naturalWidth, img.naturalHeight);
    const sideways = quarterTurns % 2 !== 0;
    canvas.width = sideways ? height : width;
    canvas.height = sideways ? width : height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new UndecodableImage();
    ctx.fillStyle = "#fff"; // a see-through PNG would turn black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((quarterTurns * Math.PI) / 2);
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
    let jpeg: Blob | null = null;
    for (const quality of [0.85, 0.7, 0.5]) {
      jpeg = await encode(canvas, quality);
      if (jpeg.size <= PAPER_MAX_BYTES) break;
    }
    const clean = stripMetadata(new Uint8Array(await jpeg!.arrayBuffer()));
    return { jpeg: new Blob([clean], { type: "image/jpeg" }), width: canvas.width, height: canvas.height };
  } finally {
    canvas.width = canvas.height = 0; // iOS keeps a canvas' memory until then
    done();
  }
}
