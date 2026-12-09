-- Isolated durable Pass pilot tables. PostgreSQL and SQLite compatible.
CREATE TABLE IF NOT EXISTS pass_events (slug TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pass_claim_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS pass_limit_expiry ON pass_claim_limits(expires_at);

CREATE TABLE IF NOT EXISTS pass_passports (id TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL, expires_at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS pass_passports_expiry ON pass_passports(expires_at);

CREATE TABLE IF NOT EXISTS pass_staff_config (id TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pass_staff_sessions (id TEXT PRIMARY KEY, account_id TEXT NOT NULL, expires_at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS pass_staff_sessions_expiry ON pass_staff_sessions(expires_at);
CREATE INDEX IF NOT EXISTS pass_staff_sessions_account ON pass_staff_sessions(account_id);
