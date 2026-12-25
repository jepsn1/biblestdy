-- Paper notes: photos of handwritten pages, read into a note (additive).
-- paper_reading: 1-6 pages that become a new note (target 'new', note id =
--   reading id) or text for an existing one ('insert'). A note's photos are
--   the pages of its 'done' readings. checks = open questions about the
--   result, never in the note's text.
-- paper_page: one photo (JPEG bytes in data) and its place in the job queue;
--   worker_id + heartbeat_at = the API process reading it now. raw = what the
--   reader returned, nulled once the reading is done.
-- paper_consent: who agreed to which consent wording.
-- paper_usage: one row per reading attempt, for the user's daily allowance
--   and the spending limits. user_id goes null with the account, so deleting
--   one never gives its spending back. cost_micros null = not settled: the
--   reservation counts. Micros = millionths of a US dollar.
-- Run BEFORE deploying this code (node apps/api/migrations/run.mjs).

BEGIN;

CREATE TABLE IF NOT EXISTS paper_reading (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  note_id uuid REFERENCES note (id) ON DELETE CASCADE,
  target text NOT NULL CHECK (target IN ('new', 'insert')),
  status text NOT NULL DEFAULT 'collecting'
    CHECK (status IN ('collecting', 'reading', 'attention', 'ready', 'done')),
  reader_kind text NOT NULL CHECK (reader_kind IN ('claude', 'fake')),
  place jsonb,
  translation_id text NOT NULL,
  locale text NOT NULL CHECK (locale IN ('da', 'en')),
  result jsonb,
  checks jsonb NOT NULL DEFAULT '[]',
  left_out jsonb NOT NULL DEFAULT '[]',
  linked integer NOT NULL DEFAULT 0,
  renumbered boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS paper_reading_user_status_idx
  ON paper_reading (user_id, status);
CREATE INDEX IF NOT EXISTS paper_reading_note_id_idx
  ON paper_reading (note_id);

CREATE TABLE IF NOT EXISTS paper_page (
  id uuid PRIMARY KEY,
  reading_id uuid NOT NULL REFERENCES paper_reading (id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  position integer NOT NULL,
  state text NOT NULL DEFAULT 'uploaded'
    CHECK (state IN ('uploaded', 'queued', 'reading', 'read', 'failed', 'skipped')),
  worker_id text,
  heartbeat_at timestamptz,
  error_code text,
  width integer NOT NULL,
  height integer NOT NULL,
  byte_size integer NOT NULL,
  data bytea NOT NULL,
  raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS paper_page_reading_idx
  ON paper_page (reading_id, position);
CREATE INDEX IF NOT EXISTS paper_page_user_id_idx
  ON paper_page (user_id);
CREATE INDEX IF NOT EXISTS paper_page_state_idx
  ON paper_page (state, created_at);

CREATE TABLE IF NOT EXISTS paper_consent (
  user_id text PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  version integer NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS paper_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text REFERENCES "user" (id) ON DELETE SET NULL,
  at timestamptz NOT NULL DEFAULT now(),
  outcome text NOT NULL,
  tokens_in integer,
  tokens_out integer,
  reserved_micros integer NOT NULL,
  cost_micros integer
);

CREATE INDEX IF NOT EXISTS paper_usage_at_idx ON paper_usage (at);
CREATE INDEX IF NOT EXISTS paper_usage_user_at_idx ON paper_usage (user_id, at);

COMMIT;
