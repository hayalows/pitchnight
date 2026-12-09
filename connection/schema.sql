-- Dedicated OFFSCRIPT_CONNECTION_DB; never apply to the subscribers DB.
CREATE TABLE IF NOT EXISTS connection_rooms (
 room TEXT PRIMARY KEY,
 version INTEGER NOT NULL DEFAULT 0,
 expires_at INTEGER NOT NULL,
 state TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS connection_expiry ON connection_rooms(expires_at);
