-- Scan with the phone (additive): a computer asks the user's phone for pages
-- for the note open there.
-- paper_request: one row per ask. Its reading (same id) is made with the
--   phone's first page, so an unused ask is no unfinished reading.
--   session_id = the asking computer: signing out there ends it.
--   phone_until = the phone has its scan view open until then, unless it says
--   so again. notified = devices the notification was accepted for.
-- paper_reading.asked = its pages come from such a phone.
-- Run BEFORE deploying this code (node apps/api/migrations/run.mjs).

BEGIN;

CREATE TABLE IF NOT EXISTS paper_request (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  session_id text NOT NULL REFERENCES session (id) ON DELETE CASCADE,
  note_id uuid NOT NULL REFERENCES note (id) ON DELETE CASCADE,
  translation_id text NOT NULL,
  locale text NOT NULL CHECK (locale IN ('da', 'en')),
  phone_until timestamptz,
  notified integer NOT NULL DEFAULT 0,
  asked_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS paper_request_user_idx
  ON paper_request (user_id, asked_at);

ALTER TABLE paper_reading
  ADD COLUMN IF NOT EXISTS asked boolean NOT NULL DEFAULT false;

COMMIT;
