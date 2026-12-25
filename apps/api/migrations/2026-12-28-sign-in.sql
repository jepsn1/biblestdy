-- Passkeys, and one Google/Apple account opens one of ours (additive).
-- Run BEFORE deploying this code (node apps/api/migrations/run.mjs).

BEGIN;

CREATE TABLE IF NOT EXISTS passkey (
  id text PRIMARY KEY,
  name text,
  public_key text NOT NULL,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  credential_id text NOT NULL,
  counter bigint NOT NULL,
  device_type text NOT NULL,
  backed_up boolean NOT NULL,
  transports text,
  created_at timestamp DEFAULT now(),
  aaguid text,
  CONSTRAINT passkey_credential_id_unique UNIQUE (credential_id)
);
CREATE INDEX IF NOT EXISTS passkey_user_id_idx ON passkey (user_id);

-- Until now nothing wrote to "account" (codes and links only)
CREATE UNIQUE INDEX IF NOT EXISTS account_provider_account
  ON account (provider_id, account_id);

COMMIT;
