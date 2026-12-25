-- A small copy of each paper photo (additive): the note's row shows it, so
-- opening a note doesn't fetch the photo itself. Null = none was sent; the
-- photo stands in.
-- Run BEFORE deploying this code (node apps/api/migrations/run.mjs).

BEGIN;

ALTER TABLE paper_page ADD COLUMN IF NOT EXISTS thumb bytea;

COMMIT;
