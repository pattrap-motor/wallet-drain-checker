export type RiskLevel = "safe" | "warning" | "drained";

export interface Finding {
  title: string;
  detail: string;
  severity: "info" | "warning" | "danger";
}

export interface WalletReport {
  wallet_address: string;
  chain: string;
  risk_level: RiskLevel;
  risk_score: number;
  summary_reasons: Finding[];
  data_source: string;
  is_demo_data: boolean;
  checked_at: string;
  balance: string | null;
  transaction_count: number | null;
  scan_depth: string;
}
