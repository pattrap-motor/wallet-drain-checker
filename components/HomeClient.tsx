"use client";

import { useCallback, useEffect, useState } from "react";
import { CHAINS, shortenAddress } from "@/lib/chains";
import type { WalletReport } from "@/lib/types";

const DONATION_ADDRESS = "0x46B95Db15f683D843fE83205bDEEA95b80272159";

const RISK_LABEL: Record<string, string> = {
  safe: "Safe / Low Risk",
  warning: "Caution / Medium Risk",
  drained: "Drained / High Risk",
};

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? "Copied!" : label}
    </button>
  );
}

function ReportCard({ report }: { report: WalletReport }) {
  return (
    <section className="card" aria-label="Wallet check result">
      <p>
        <span className={`badge ${report.risk_level}`}>{RISK_LABEL[report.risk_level]}</span>{" "}
        {report.is_demo_data ? <span className="badge warning">Demo / Sample Mode</span> : null}
      </p>
      <p className="score">{report.risk_score} / 100 risk score</p>
      <p className="muted">
        Wallet <span className="mono">{shortenAddress(report.wallet_address)}</span> on{" "}
        {CHAINS.find((chain) => chain.id === report.chain)?.name ?? report.chain} · Checked{" "}
        {new Date(report.checked_at).toLocaleString()}
      </p>
      <p>
        <CopyButton text={report.wallet_address} label="Copy Address" />
      </p>
      <p className="muted">{report.scan_depth}</p>
      <h2>What we found</h2>
      {report.summary_reasons.map((finding, index) => (
        <div className="finding" key={index}>
          <strong>{finding.title}</strong>
          <p>{finding.detail}</p>
        </div>
      ))}
      <p className="muted">
        If a finding mentions a risky token permission, consider revoking permissions you no longer
        need from a trusted revoke tool or your wallet settings. This checker only reads public
        blockchain data — it cannot move funds or revoke anything for you.
      </p>
    </section>
  );
}

export default function HomeClient({ qrDataUrl }: { qrDataUrl: string }) {
  const [tab, setTab] = useState<"check" | "recent">("check");
  const [address, setAddress] = useState("");
  const [chain, setChain] = useState("ethereum");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<WalletReport | null>(null);
  const [cached, setCached] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState<boolean | null>(null);

  const [recent, setRecent] = useState<WalletReport[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [chainFilter, setChainFilter] = useState("");
  const [riskFilter, setRiskFilter] = useState("");

  const loadRecent = useCallback(async () => {
    setRecentLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set("q", search);
      if (chainFilter) params.set("chain", chainFilter);
      if (riskFilter) params.set("risk", riskFilter);
      const response = await fetch(`/api/recent?${params.toString()}`);
      const data = await response.json();
      setRecent(data.reports ?? []);
      setStorageAvailable(data.storage_available ?? null);
    } catch {
      setRecent([]);
    } finally {
      setRecentLoading(false);
    }
  }, [search, chainFilter, riskFilter]);

  useEffect(() => {
    if (tab === "recent") void loadRecent();
  }, [tab, loadRecent]);

  async function runCheck(fresh: boolean) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, chain, fresh }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        setReport(null);
        return;
      }
      setReport(data.report);
      setCached(Boolean(data.cached));
      setStorageAvailable(data.storage_available ?? null);
    } catch {
      setError("We could not reach the checker service. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="wrap">
      <h1>Wallet Drain Checker</h1>
      <p className="muted">
        Paste a public wallet address to check if a wallet is drained, review risky token approvals,
        and spot suspicious outbound transfers — in plain English.
      </p>

      <div className="safety" role="note">
        <strong>Stay safe:</strong> this checker only needs a public wallet address. Never enter a
        seed phrase, recovery phrase, or private key here or anywhere else. No legitimate checker
        will ever ask for them.
      </div>

      <nav className="tabs" aria-label="Main views">
        <button type="button" className={tab === "check" ? "active" : ""} onClick={() => setTab("check")}>
          Check Wallet
        </button>
        <button type="button" className={tab === "recent" ? "active" : ""} onClick={() => setTab("recent")}>
          Recent Checks
        </button>
      </nav>

      {tab === "check" ? (
        <>
          <section className="card">
            <h2>Check a wallet</h2>
            <form
              className="checker"
              onSubmit={(event) => {
                event.preventDefault();
                void runCheck(false);
              }}
            >
              <label>
                Wallet address
                <input
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  placeholder="0x…"
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
              <label>
                Network
                <select value={chain} onChange={(event) => setChain(event.target.value)}>
                  {CHAINS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="primary" disabled={loading}>
                {loading ? "Checking…" : "Check Wallet"}
              </button>
            </form>
            {error ? (
              <p className="error" role="alert">
                {error}
              </p>
            ) : null}
            {cached ? (
              <p className="muted">
                Showing a saved result from the last 15 minutes.{" "}
                <button type="button" className="ghost" onClick={() => void runCheck(true)} disabled={loading}>
                  Run a fresh check
                </button>
              </p>
            ) : null}
            {storageAvailable === false ? (
              <p className="muted">
                Note: report storage is currently unavailable, so this result was not saved to Recent
                Checks.
              </p>
            ) : null}
          </section>

          {report ? <ReportCard report={report} /> : null}

          <section className="card">
            <h2>Plain-English guide</h2>
            <p>
              <strong>Token approval (permission):</strong> when you use an app, you sometimes give a
              contract permission to spend a token for you. An unlimited permission lets it spend any
              amount until you revoke it.
            </p>
            <p>
              <strong>Outbound transfer:</strong> tokens leaving the wallet. Many tokens leaving in a
              short burst can be a drain pattern.
            </p>
            <p>
              <strong>Drainer:</strong> a scam site or contract designed to trick people into giving
              away permissions or signing transfers.
            </p>
          </section>

          <section className="card">
            <h2>Trust &amp; Methodology Disclaimer</h2>
            <p>
              This checker reads public blockchain data and looks for risk signals such as rapid
              outbound transfers, risky token permissions, and flagged counterparties. Automated
              on-chain analysis cannot guarantee 100% detection of every exploit, newly deployed
              drainer, or off-chain compromise such as a leaked private key. Treat the result as
              helpful guidance, not a final verdict, and always review permissions you no longer
              need.
            </p>
          </section>
        </>
      ) : (
        <section className="card">
          <h2>Recent Checks</h2>
          <div className="filters">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by wallet address"
              aria-label="Search by wallet address"
            />
            <select value={chainFilter} onChange={(event) => setChainFilter(event.target.value)} aria-label="Filter by network">
              <option value="">All networks</option>
              {CHAINS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <select value={riskFilter} onChange={(event) => setRiskFilter(event.target.value)} aria-label="Filter by risk level">
              <option value="">All risk levels</option>
              <option value="safe">Safe / Low Risk</option>
              <option value="warning">Caution / Medium Risk</option>
              <option value="drained">Drained / High Risk</option>
            </select>
          </div>
          {recentLoading ? <p className="muted">Loading recent checks…</p> : null}
          {!recentLoading && recent.length === 0 ? (
            <p className="muted">No saved checks match yet. Run a wallet check and it will appear here.</p>
          ) : null}
          {recent.map((item, index) => (
            <div className="recent-row" key={`${item.wallet_address}-${item.checked_at}-${index}`}>
              <span className={`badge ${item.risk_level}`}>{RISK_LABEL[item.risk_level]}</span>{" "}
              <span className="mono">{shortenAddress(item.wallet_address)}</span>{" "}
              <span className="muted">
                {CHAINS.find((chainItem) => chainItem.id === item.chain)?.name ?? item.chain} · Score{" "}
                {item.risk_score} · {new Date(item.checked_at).toLocaleString()}
                {item.is_demo_data ? " · Demo" : ""}
              </span>
            </div>
          ))}
        </section>
      )}

      <section className="card donation" aria-label="Buy the Creator a Coffee">
        {qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qrDataUrl} alt="QR code for the optional donation wallet address" />
        ) : (
          <div className="mono">{shortenAddress(DONATION_ADDRESS)}</div>
        )}
        <div>
          <h2>Buy the Creator a Coffee</h2>
          <p>
            If this checker helped you, you may optionally send a small tip. Donations are completely
            optional and never required to use the checker.
          </p>
          <p className="mono">{DONATION_ADDRESS}</p>
          <p>
            <CopyButton text={DONATION_ADDRESS} label="Copy Address" />
          </p>
          <p className="muted">
            Supported EVM networks: Ethereum, Base, Arbitrum, Polygon, BNB Chain. Example tip
            amounts: $2, $5, or $10 worth of ETH or stablecoins.
          </p>
        </div>
      </section>

      <footer>
        <p>Built by Ciptanala Devs</p>
        <p>Read-only and non-custodial. This site never asks for a seed phrase or private key.</p>
      </footer>
    </main>
  );
}
