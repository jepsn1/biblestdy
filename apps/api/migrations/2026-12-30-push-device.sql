-- Phones that may be notified (additive): one row per sign-in, gone with it.
-- token = Apple's number for the app on that phone; one phone, one row.
-- Run BEFORE deploying this code (node apps/api/migrations/run.mjs).

BEGIN;

CREATE TABLE IF NOT EXISTS push_device (
  session_id text PRIMARY KEY REFERENCES session(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  locale text NOT NULL CHECK (locale IN ('da', 'en')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_device_user_idx ON push_device (user_id);

COMMIT;
