import { NextResponse } from "next/server";
import { getChain, isValidAddress } from "@/lib/chains";
import { checkRateLimit, ensureTables, findCachedReport, getPool, saveReport } from "@/lib/db";
import { scanWallet } from "@/lib/scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { address?: string; chain?: string; fresh?: boolean };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Please send a wallet address and a network to check." },
      { status: 400 },
    );
  }

  const rawAddress = typeof body.address === "string" ? body.address.trim() : "";
  if (!isValidAddress(rawAddress)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "That wallet address does not look valid. Please paste a public address that starts with 0x followed by 40 letters or numbers.",
      },
      { status: 400 },
    );
  }

  const chain = getChain(typeof body.chain === "string" ? body.chain : "ethereum");
  if (!chain) {
    return NextResponse.json(
      { ok: false, error: "Please choose one of the supported networks." },
      { status: 400 },
    );
  }

  const address = rawAddress.toLowerCase();
  const fresh = body.fresh === true;
  const db = getPool();
  let storageAvailable = false;

  if (db) {
    try {
      await ensureTables(db);
      storageAvailable = true;

      if (!fresh) {
        const cached = await findCachedReport(db, address, chain.id);
        if (cached) {
          return NextResponse.json({ ok: true, report: cached, cached: true, storage_available: true });
        }
      }

      const rate = await checkRateLimit(db, address, chain.id);
      if (!rate.allowed) {
        return NextResponse.json({ ok: false, error: rate.message }, { status: 429 });
      }
    } catch (error) {
      console.error("Database unavailable during check:", error);
      storageAvailable = false;
    }
  }

  const report = await scanWallet(address, chain);

  if (db && storageAvailable) {
    try {
      await saveReport(db, report);
    } catch (error) {
      console.error("Failed to save report:", error);
      storageAvailable = false;
    }
  }

  return NextResponse.json({ ok: true, report, cached: false, storage_available: storageAvailable });
}
