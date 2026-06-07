-- 001_init.sql - PostgreSQL schema for authoritative money/identity state (RFC §2.2).
-- Money columns use NUMERIC, never floats. Idempotent via IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL    PRIMARY KEY,
  username      TEXT         UNIQUE NOT NULL,
  password_hash TEXT         NOT NULL,
  country       TEXT,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wallets (
  id         BIGSERIAL     PRIMARY KEY,
  user_id    BIGINT        NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  balance    NUMERIC(20,2) NOT NULL DEFAULT 0,   -- never floats for money
  updated_at TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- Append-only ledger; every money movement is recorded here.
CREATE TABLE IF NOT EXISTS transactions (
  id         BIGSERIAL     PRIMARY KEY,
  user_id    BIGINT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT          NOT NULL CHECK (type IN ('earning', 'prize_payout', 'pool_contribution')),
  amount     NUMERIC(20,2) NOT NULL,             -- signed minor-unit-safe amount
  ref_id     BIGINT,                             -- links to snapshot / earning batch
  created_at TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_ref  ON transactions(ref_id);

-- Immutable record of each closed week; doubles as a saga state machine.
CREATE TABLE IF NOT EXISTS weekly_snapshots (
  id          BIGSERIAL     PRIMARY KEY,
  week_no     INT           UNIQUE NOT NULL,
  prize_pool  NUMERIC(20,2) NOT NULL DEFAULT 0,
  status      TEXT          NOT NULL DEFAULT 'snapshotting'
                            CHECK (status IN ('snapshotting', 'distributing', 'done')),
  snapshot_at TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- One row per paid rank - audit-grade, idempotent on retries.
CREATE TABLE IF NOT EXISTS prize_distributions (
  id          BIGSERIAL     PRIMARY KEY,
  snapshot_id BIGINT        NOT NULL REFERENCES weekly_snapshots(id) ON DELETE CASCADE,
  user_id     BIGINT        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rank        INT           NOT NULL CHECK (rank BETWEEN 1 AND 100),
  amount      NUMERIC(20,2) NOT NULL,
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  UNIQUE (snapshot_id, rank),       -- idempotency guard: no double-pay per rank
  UNIQUE (snapshot_id, user_id)     -- idempotency guard: no double-pay per user
);

CREATE INDEX IF NOT EXISTS idx_prize_distributions_snapshot ON prize_distributions(snapshot_id);
