import { NextResponse } from "next/server";
import { ensureTables, getPool, listRecentReports } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? undefined;
  const chain = searchParams.get("chain") ?? undefined;
  const risk = searchParams.get("risk") ?? undefined;

  const db = getPool();
  if (!db) {
    return NextResponse.json({ ok: true, reports: [], storage_available: false });
  }

  try {
    await ensureTables(db);
    const reports = await listRecentReports(db, { query, chain, risk });
    return NextResponse.json({ ok: true, reports, storage_available: true });
  } catch (error) {
    console.error("Failed to list recent reports:", error);
    return NextResponse.json({ ok: true, reports: [], storage_available: false });
  }
}
