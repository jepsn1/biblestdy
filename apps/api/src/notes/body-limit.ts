import { json } from 'express';

/** Parses /api/notes bodies. A legal note (100,000 characters, note.dto.ts)
 * is up to 300 kB as UTF-8, more once JSON-escaped: over express' 100 kB
 * default, which every other route keeps. */
export function noteBodyParser() {
  return json({ limit: '512kb' });
}
