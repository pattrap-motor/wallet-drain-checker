# Wallet Drain Checker

A free, read-only web app that helps people check whether an EVM wallet shows drain patterns, risky token approvals (permissions), or flagged counterparties. All visible copy is in English. The checker only uses public wallet addresses — it never asks for a seed phrase, recovery phrase, or private key.

Built by Ciptanala Devs.

## Supported networks

Ethereum (deepest scan), Base, Arbitrum, BNB Chain, Polygon. Non-Ethereum reports honestly state their lighter scan depth. If live data is unreachable, the API returns a clearly labeled demo report (`is_demo_data: true`).

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in values:

   - `DATABASE_URL` — Postgres connection string (for example from Neon). Tables are created automatically on first use from `db/schema.sql`; no manual migration is required, but you may run `db/schema.sql` yourself if you prefer.
   - `NEXT_PUBLIC_SITE_URL` — your public URL, used for canonical links, Open Graph, `robots.txt`, and `sitemap.xml`.
   - Optional RPC overrides: `ETHEREUM_RPC_URL`, `BASE_RPC_URL`, `ARBITRUM_RPC_URL`, `BNB_RPC_URL`, `POLYGON_RPC_URL`.
   - Optional `BLOCKSCOUT_API_URL` for the Ethereum deep scan.

3. Run locally:

   ```bash
   npm run dev
   ```

## Database

- `wallet_checks` stores every report: `id`, `wallet_address` (lowercase), `chain`, `risk_level` (`safe` | `warning` | `drained`), `risk_score` (0–100), `summary_reasons` (JSONB), `data_source`, `is_demo_data`, `checked_at`, plus indexes.
- `request_logs` powers database-backed rate limiting: 6 fresh checks per wallet address and 120 globally per 10 minutes.
- Repeat checks within 15 minutes return the saved report unless a fresh check is requested.
- If `DATABASE_URL` is missing or the database is unavailable, the page still works and the API reports `storage_available: false`; no internal error details are exposed.

## Deploy on Vercel (free subdomain)

1. Push this folder to a GitHub repository.
2. In Vercel, choose **Add New → Project** and import the repository. The free `*.vercel.app` subdomain is assigned automatically.
3. Add a Postgres database (Vercel Marketplace → Neon) and set `DATABASE_URL` in Project Settings → Environment Variables.
4. Set `NEXT_PUBLIC_SITE_URL` to your `https://<project>.vercel.app` URL.
5. Deploy. Tables are created automatically on the first check.

## Verify end to end

1. Open the home page and submit an invalid address such as `hello` — expect a friendly English validation error (HTTP 400 from `POST /api/check`).
2. Submit a valid Ethereum address — expect a report with a risk badge and score.
3. Open **Recent Checks** — the saved report should appear; test the address search and network/risk filters.
4. Check the same wallet again within 15 minutes — expect the saved result with a **Run a fresh check** option.
5. Run more than 6 fresh checks for one wallet within 10 minutes — expect a friendly rate-limit message (HTTP 429).

## Security notes

- All secrets stay server-side in environment variables; nothing secret is shipped to the browser.
- Database access uses parameterized queries only.
- Stored data is limited to public wallet addresses, check metadata, and minimal rate-limit rows.
