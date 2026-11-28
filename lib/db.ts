import { Pool } from "pg";
import type { WalletReport } from "./types";

let pool: Pool | null = null;
let tablesReady = false;

export function getPool(): Pool | null {
  const url = process.env.DATABASE_URL;
  if (!url || url.trim() === "") return null;
  if (!pool) {
    pool = new Pool({ connectionString: url, max: 5 });
  }
  return pool;
}

const SCHEMA_SQL = `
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
CREATE INDEX IF NOT EXISTS idx_wallet_checks_address_chain_time ON wallet_checks (wallet_address, chain, checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_checks_checked_at ON wallet_checks (checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_wallet_checks_risk_level ON wallet_checks (risk_level);
CREATE TABLE IF NOT EXISTS request_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT NOT NULL,
  chain TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_request_logs_address_time ON request_logs (wallet_address, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_request_logs_time ON request_logs (requested_at DESC);
`;

export async function ensureTables(db: Pool): Promise<void> {
  if (tablesReady) return;
  await db.query(SCHEMA_SQL);
  tablesReady = true;
}

export async function findCachedReport(
  db: Pool,
  walletAddress: string,
  chain: string,
): Promise<WalletReport | null> {
  const result = await db.query(
    `SELECT wallet_address, chain, risk_level, risk_score, summary_reasons,
            data_source, is_demo_data, checked_at
       FROM wallet_checks
      WHERE wallet_address = $1 AND chain = $2
        AND checked_at > NOW() - INTERVAL '15 minutes'
      ORDER BY checked_at DESC
      LIMIT 1`,
    [walletAddress, chain],
  );
  if (result.rowCount === 0) return null;
  const row = result.rows[0];
  return {
    wallet_address: row.wallet_address,
    chain: row.chain,
    risk_level: row.risk_level,
    risk_score: row.risk_score,
    summary_reasons: row.summary_reasons ?? [],
    data_source: row.data_source,
    is_demo_data: row.is_demo_data,
    checked_at: new Date(row.checked_at).toISOString(),
    balance: null,
    transaction_count: null,
    scan_depth: "Saved report from a recent check (within 15 minutes).",
  };
}

export async function checkRateLimit(
  db: Pool,
  walletAddress: string,
  chain: string,
): Promise<{ allowed: boolean; message?: string }> {
  const perAddress = await db.query(
    `SELECT COUNT(*)::int AS count FROM request_logs
      WHERE wallet_address = $1 AND requested_at > NOW() - INTERVAL '10 minutes'`,
    [walletAddress],
  );
  if (perAddress.rows[0].count >= 6) {
    return {
      allowed: false,
      message:
        "This wallet has been checked several times in the last few minutes. Please wait a little and try again.",
    };
  }
  const global = await db.query(
    `SELECT COUNT(*)::int AS count FROM request_logs
      WHERE requested_at > NOW() - INTERVAL '10 minutes'`,
  );
  if (global.rows[0].count >= 120) {
    return {
      allowed: false,
      message:
        "The checker is receiving many requests right now. Please wait a little and try again.",
    };
  }
  await db.query(
    `INSERT INTO request_logs (wallet_address, chain) VALUES ($1, $2)`,
    [walletAddress, chain],
  );
  return { allowed: true };
}

export async function saveReport(db: Pool, report: WalletReport): Promise<void> {
  await db.query(
    `INSERT INTO wallet_checks
       (wallet_address, chain, risk_level, risk_score, summary_reasons, data_source, is_demo_data, checked_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)`,
    [
      report.wallet_address,
      report.chain,
      report.risk_level,
      report.risk_score,
      JSON.stringify(report.summary_reasons),
      report.data_source,
      report.is_demo_data,
      report.checked_at,
    ],
  );
}

export interface RecentFilters {
  query?: string;
  chain?: string;
  risk?: string;
}

export async function listRecentReports(
  db: Pool,
  filters: RecentFilters,
): Promise<WalletReport[]> {
  const conditions: string[] = [];
  const values: string[] = [];
  if (filters.query) {
    values.push(`%${filters.query.toLowerCase()}%`);
    conditions.push(`wallet_address LIKE $${values.length}`);
  }
  if (filters.chain) {
    values.push(filters.chain);
    conditions.push(`chain = $${values.length}`);
  }
  if (filters.risk) {
    values.push(filters.risk);
    conditions.push(`risk_level = $${values.length}`);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const result = await db.query(
    `SELECT wallet_address, chain, risk_level, risk_score, summary_reasons,
            data_source, is_demo_data, checked_at
       FROM wallet_checks
       ${where}
      ORDER BY checked_at DESC
      LIMIT 50`,
    values,
  );
  return result.rows.map((row) => ({
    wallet_address: row.wallet_address,
    chain: row.chain,
    risk_level: row.risk_level,
    risk_score: row.risk_score,
    summary_reasons: row.summary_reasons ?? [],
    data_source: row.data_source,
    is_demo_data: row.is_demo_data,
    checked_at: new Date(row.checked_at).toISOString(),
    balance: null,
    transaction_count: null,
    scan_depth: "Saved report.",
  }));
}
