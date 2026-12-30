BEGIN;
ALTER TABLE playforge.builds ALTER COLUMN file_size_bytes TYPE bigint;
CREATE TABLE IF NOT EXISTS playforge.drive_uploads (
  id text PRIMARY KEY,
  game_id text NOT NULL REFERENCES playforge.games(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES playforge.profiles(id),
  file_id text NOT NULL UNIQUE,
  session_url text,
  meta jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON playforge.drive_uploads TO playforge_app;
CREATE INDEX IF NOT EXISTS drive_uploads_owner ON playforge.drive_uploads(owner_id,created_at);
COMMIT;
