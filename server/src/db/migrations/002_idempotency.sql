-- 002_idempotency.sql - Add idempotency key to transactions to prevent double-charging (RFC §2.2, ADR-004 style).

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_idempotency ON transactions(idempotency_key) WHERE idempotency_key IS NOT NULL;
