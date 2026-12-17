import { NextResponse } from "next/server";
import { isAIConfigured } from "@/lib/ai/provider";
import { isSupabaseConfigured } from "@/lib/db/repository";
import { STELLAR_CONFIG } from "@/lib/stellar/config";

export async function GET() {
  let horizonReachable = false;
  let rpcReachable = false;

  try {
    const res = await fetch(`${STELLAR_CONFIG.horizonUrl}/`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    horizonReachable = res.ok;
  } catch {
    horizonReachable = false;
  }

  try {
    const res = await fetch(STELLAR_CONFIG.rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getHealth" }),
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    rpcReachable = res.ok;
  } catch {
    rpcReachable = false;
  }

  return NextResponse.json({
    status: "ok",
    network: STELLAR_CONFIG.network,
    horizonReachable,
    rpcReachable,
    escrowContractConfigured: Boolean(STELLAR_CONFIG.escrowContractId),
    escrowContractId: STELLAR_CONFIG.escrowContractId || null,
    supabaseConfigured: isSupabaseConfigured(),
    storageMode: isSupabaseConfigured() ? "supabase" : "local-json",
    aiConfigured: isAIConfigured(),
  });
}
