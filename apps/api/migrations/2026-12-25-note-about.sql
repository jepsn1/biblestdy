-- What a note is about: one book, optionally one chapter (additive).
-- about_scheme ('eng' | 'org') = whose chapter numbering about_chapter uses.
-- All null = not chosen: every existing note, no backfill.
-- Run BEFORE deploying this code (node apps/api/migrations/run.mjs): the API
-- reads these columns with every note.

BEGIN;

ALTER TABLE note ADD COLUMN IF NOT EXISTS about_book text;
ALTER TABLE note ADD COLUMN IF NOT EXISTS about_chapter integer;
ALTER TABLE note ADD COLUMN IF NOT EXISTS about_scheme text;

ALTER TABLE note DROP CONSTRAINT IF EXISTS note_about_check;
ALTER TABLE note ADD CONSTRAINT note_about_check CHECK (
  (about_chapter IS NULL) = (about_scheme IS NULL)
  AND (about_chapter IS NULL OR about_book IS NOT NULL)
  AND (about_chapter IS NULL OR about_chapter > 0)
  AND (about_scheme IS NULL OR about_scheme IN ('eng', 'org'))
);

COMMIT;
