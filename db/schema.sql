CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS wallet_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT NOT NULL,
  chain TEXT NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('safe', 'warning', 'drained')),
  risk_score INTEGER NOT NULL CHECK (risk_score >= 0 AND risk_score <= 100),
  summary_reasons JSONB NOT NULL DEFAULT '[]'::jsonb,
  data_source TEXT NOT NULL,
  is_demo_data BOOLEAN NOT NULL DEFAULT FALSE,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_checks_address_chain_time
  ON wallet_checks (wallet_address, chain, checked_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_checks_checked_at
  ON wallet_checks (checked_at DESC);

CREATE INDEX IF NOT EXISTS idx_wallet_checks_risk_level
  ON wallet_checks (risk_level);

CREATE TABLE IF NOT EXISTS request_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT NOT NULL,
  chain TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_request_logs_address_time
  ON request_logs (wallet_address, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_request_logs_time
  ON request_logs (requested_at DESC);
