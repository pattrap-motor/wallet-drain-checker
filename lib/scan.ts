import type { ChainConfig } from "./chains";
import type { Finding, RiskLevel, WalletReport } from "./types";

const APPROVAL_TOPIC =
  "0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925";
const MAX_UINT256 = (1n << 256n) - 1n;

async function fetchJson(url: string, init?: RequestInit, timeoutMs = 12000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function rpcCall(chain: ChainConfig, method: string, params: unknown[]): Promise<unknown> {
  const data = (await fetchJson(chain.rpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  })) as { result?: unknown; error?: { message?: string } };
  if (data.error) throw new Error(data.error.message ?? "RPC error");
  return data.result;
}

function formatBalance(weiHex: string, symbol: string): string {
  const wei = BigInt(weiHex);
  const whole = wei / 10n ** 18n;
  const fraction = (wei % 10n ** 18n).toString().padStart(18, "0").slice(0, 6);
  return `${whole.toString()}.${fraction} ${symbol}`;
}

interface DeepScanResult {
  findings: Finding[];
  score: number;
  ok: boolean;
}

async function blockscoutDeepScan(address: string): Promise<DeepScanResult> {
  const base = (process.env.BLOCKSCOUT_API_URL ?? "https://eth.blockscout.com/api/v2").replace(/\/$/, "");
  const findings: Finding[] = [];
  let score = 0;
  let ok = false;

  // Recent token transfers: look for rapid outbound bursts.
  try {
    const transfers = (await fetchJson(
      `${base}/addresses/${address}/token-transfers?type=ERC-20`,
    )) as { items?: Array<Record<string, unknown>> };
    ok = true;
    const items = transfers.items ?? [];
    const outbound = items.filter((item) => {
      const from = item.from as { hash?: string } | undefined;
      return from?.hash?.toLowerCase() === address;
    });
    const times = outbound
      .map((item) => Date.parse(String(item.timestamp ?? "")))
      .filter((value) => !Number.isNaN(value))
      .sort((a, b) => b - a);
    let burst = false;
    for (let i = 0; i + 4 < times.length; i += 1) {
      if (times[i] - times[i + 4] <= 60 * 60 * 1000) burst = true;
    }
    if (burst) {
      score += 40;
      findings.push({
        title: "Rapid outbound transfers detected",
        detail:
          "Several tokens left this wallet within a short time window. That pattern can match a wallet drain, although planned transfers can look similar.",
        severity: "danger",
      });
    } else if (outbound.length > 0) {
      findings.push({
        title: "Recent outbound transfers look spaced out",
        detail: `Found ${outbound.length} recent outgoing token transfer(s) without a rapid burst pattern.`,
        severity: "info",
      });
    }

    // Scam-labeled counterparties among recent transfers.
    const counterparties = new Set<string>();
    for (const item of items.slice(0, 20)) {
      const from = (item.from as { hash?: string } | undefined)?.hash;
      const to = (item.to as { hash?: string } | undefined)?.hash;
      if (from && from.toLowerCase() !== address) counterparties.add(from.toLowerCase());
      if (to && to.toLowerCase() !== address) counterparties.add(to.toLowerCase());
    }
    let scamHits = 0;
    for (const counterparty of [...counterparties].slice(0, 6)) {
      try {
        const info = (await fetchJson(`${base}/addresses/${counterparty}`, undefined, 6000)) as {
          is_scam?: boolean;
          name?: string | null;
        };
        const label = `${info.name ?? ""}`.toLowerCase();
        if (info.is_scam || label.includes("scam") || label.includes("phishing")) scamHits += 1;
      } catch {
        // Ignore single-counterparty lookup failures.
      }
    }
    if (scamHits > 0) {
      score += 35;
      findings.push({
        title: "Interaction with a flagged address",
        detail:
          "At least one recent counterparty is labeled as a scam or phishing address by the explorer. Treat further interaction with it as unsafe.",
        severity: "danger",
      });
    }
  } catch {
    // Transfer scan unavailable; approval scan may still succeed.
  }

  // Recent ERC-20 Approval events where this wallet is the owner.
  try {
    const latestHex = (await rpcCall(
      { rpcUrl: process.env.ETHEREUM_RPC_URL ?? "https://ethereum-rpc.publicnode.com" } as ChainConfig,
      "eth_blockNumber",
      [],
    )) as string;
    const latest = Number(BigInt(latestHex));
    const fromBlock = Math.max(0, latest - 200000);
    const ownerTopic = `0x${address.slice(2).padStart(64, "0")}`;
    const logsUrl =
      `https://eth.blockscout.com/api?module=logs&action=getLogs` +
      `&fromBlock=${fromBlock}&toBlock=${latest}&topic0=${APPROVAL_TOPIC}&topic1=${ownerTopic}`;
    const logsData = (await fetchJson(logsUrl, undefined, 15000)) as {
      result?: Array<{ data?: string; topics?: string[] }>;
    };
    const logs = Array.isArray(logsData.result) ? logsData.result : [];
    ok = true;
    let unlimited = 0;
    let approvals = 0;
    for (const log of logs) {
      const valueHex = log.data && log.data !== "0x" ? log.data : "0x0";
      let value = 0n;
      try {
        value = BigInt(valueHex);
      } catch {
        value = 0n;
      }
      if (value > 0n) approvals += 1;
      if (value === MAX_UINT256 || value > 10n ** 30n) unlimited += 1;
    }
    if (unlimited > 0) {
      score += 30;
      findings.push({
        title: "Unlimited token permission found",
        detail:
          "This wallet recently gave at least one contract unlimited permission to spend a token. Unlimited permissions are common, but they are risky if the contract is malicious or later compromised. Consider revoking permissions you no longer need.",
        severity: "warning",
      });
    } else if (approvals > 0) {
      score += 10;
      findings.push({
        title: "Token permissions found",
        detail: `Found ${approvals} recent token permission(s) from this wallet, none of them unlimited in the scanned window.`,
        severity: "info",
      });
    } else {
      findings.push({
        title: "No recent token permissions found",
        detail: "No ERC-20 approval events from this wallet were found in the recent scanned block window.",
        severity: "info",
      });
    }
  } catch {
    // Approval scan unavailable.
  }

  return { findings, score, ok };
}

function demoReport(address: string, chain: ChainConfig): WalletReport {
  let hash = 0;
  for (const char of address) hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  const score = hash % 25;
  return {
    wallet_address: address,
    chain: chain.id,
    risk_level: "safe",
    risk_score: score,
    summary_reasons: [
      {
        title: "Demo report",
        detail:
          "Live blockchain data could not be reached, so this is a clearly labeled sample result. Run the check again when the network is available for a real report.",
        severity: "warning",
      },
    ],
    data_source: "demo",
    is_demo_data: true,
    checked_at: new Date().toISOString(),
    balance: null,
    transaction_count: null,
    scan_depth: "Demo / Sample Mode — live data unavailable.",
  };
}

export async function scanWallet(address: string, chain: ChainConfig): Promise<WalletReport> {
  const findings: Finding[] = [];
  let score = 0;
  let balance: string | null = null;
  let transactionCount: number | null = null;

  try {
    const balanceHex = (await rpcCall(chain, "eth_getBalance", [address, "latest"])) as string;
    balance = formatBalance(balanceHex, chain.symbol);
    const countHex = (await rpcCall(chain, "eth_getTransactionCount", [address, "latest"])) as string;
    transactionCount = Number(BigInt(countHex));
  } catch {
    return demoReport(address, chain);
  }

  findings.push({
    title: "Balance and activity loaded",
    detail: `Current balance is ${balance}. This wallet has sent ${transactionCount} transaction(s) on ${chain.name}.`,
    severity: "info",
  });

  if (transactionCount === 0) {
    findings.push({
      title: "No outgoing transactions yet",
      detail: "This wallet has never sent a transaction on this network, so there is no drain pattern to detect here.",
      severity: "info",
    });
  }

  let scanDepth = `Light scan on ${chain.name}: balance and activity only. Deep permission and transfer-pattern analysis is currently deepest on Ethereum.`;
  let dataSource = "live-rpc";

  if (chain.id === "ethereum") {
    const deep = await blockscoutDeepScan(address);
    if (deep.ok) {
      findings.push(...deep.findings);
      score += deep.score;
      scanDepth =
        "Deep Ethereum scan: balance, activity, recent token transfers, flagged counterparties, and recent token permissions (approvals).";
      dataSource = "live-rpc+blockscout";
    } else {
      findings.push({
        title: "Deep scan unavailable",
        detail:
          "The detailed Ethereum permission and transfer scan could not be completed this time, so this report is based on balance and activity only.",
        severity: "warning",
      });
      score += 10;
    }
  }

  score = Math.min(100, score);
  const riskLevel: RiskLevel = score >= 70 ? "drained" : score >= 30 ? "warning" : "safe";

  if (riskLevel === "safe") {
    findings.push({
      title: "No strong drain signals found",
      detail:
        "The checks above did not find a strong drain pattern. This is a risk signal, not a guarantee — always review permissions you no longer need.",
      severity: "info",
    });
  }

  return {
    wallet_address: address,
    chain: chain.id,
    risk_level: riskLevel,
    risk_score: score,
    summary_reasons: findings,
    data_source: dataSource,
    is_demo_data: false,
    checked_at: new Date().toISOString(),
    balance,
    transaction_count: transactionCount,
    scan_depth: scanDepth,
  };
}
