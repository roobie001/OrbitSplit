"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  ExternalLink,
  Layers,
  Lock,
  PlusCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useWallet } from "@/components/providers/wallet-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatStroops } from "@/lib/allocation/money";
import type { DashboardSnapshot } from "@/lib/db/types";
import { getExplorerTxUrl } from "@/lib/stellar/config";
import { formatDateTime, shortenAddress } from "@/lib/utils";

interface HealthStatus {
  horizonReachable: boolean;
  rpcReachable: boolean;
  escrowContractConfigured: boolean;
  escrowContractId: string | null;
  supabaseConfigured: boolean;
  storageMode: "supabase" | "local-json";
  aiConfigured: boolean;
}

export function DashboardView() {
  const { address, connected, connect } = useWallet();
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = address ? `?wallet=${encodeURIComponent(address)}` : "";
      const [distRes, healthRes] = await Promise.all([
        fetch(`/api/distributions${qs}`, { cache: "no-store" }),
        fetch("/api/health", { cache: "no-store" }),
      ]);

      if (!distRes.ok) {
        throw new Error("Failed to load dashboard metrics.");
      }
      const distData = (await distRes.json()) as DashboardSnapshot;
      setSnapshot(distData);

      if (healthRes.ok) {
        setHealth((await healthRes.json()) as HealthStatus);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    let active = true;
    const qs = address ? `?wallet=${encodeURIComponent(address)}` : "";
    Promise.all([
      fetch(`/api/distributions${qs}`, { cache: "no-store" }),
      fetch("/api/health", { cache: "no-store" }),
    ])
      .then(async ([distRes, healthRes]) => {
        if (!active) return;
        if (!distRes.ok) {
          throw new Error("Failed to load dashboard metrics.");
        }
        const distData = (await distRes.json()) as DashboardSnapshot;
        setSnapshot(distData);
        if (healthRes.ok) {
          setHealth((await healthRes.json()) as HealthStatus);
        }
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load dashboard."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [address]);

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Treasury & Allocation Overview
            </h1>
            <Badge variant="cyan">Testnet</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            AI-assisted recipient parsing, deterministic stroop math, bulk
            direct Stellar payouts, and Soroban escrow release batches.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          <Link href="/create">
            <Button size="default">
              <PlusCircle className="h-4 w-4" />
              Create Distribution
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-blue-500/20">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Total Distributed</CardDescription>
              <Coins className="h-4 w-4 text-cyan-400" />
            </div>
            <CardTitle className="text-2xl font-bold tabular-nums text-white">
              {snapshot ? `${snapshot.totalDistributedUsdc} USDC` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-400 tabular-nums">
            {snapshot && Number(snapshot.totalDistributedXlm) > 0
              ? `+ ${snapshot.totalDistributedXlm} XLM distributed`
              : "Verified on Stellar Testnet"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Total Distributions</CardDescription>
              <Layers className="h-4 w-4 text-blue-400" />
            </div>
            <CardTitle className="text-2xl font-bold tabular-nums text-white">
              {snapshot ? snapshot.distributionCount : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-400">
            Direct & Soroban escrow batches
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Active Distributions</CardDescription>
              <Activity className="h-4 w-4 text-emerald-400" />
            </div>
            <CardTitle className="text-2xl font-bold tabular-nums text-white">
              {snapshot ? snapshot.activeDistributionsCount : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-400">
            Awaiting approval, release, or claims
          </CardContent>
        </Card>

        <Card className="border-cyan-500/20">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription>Pending Escrow</CardDescription>
              <Lock className="h-4 w-4 text-cyan-400" />
            </div>
            <CardTitle className="text-2xl font-bold tabular-nums text-white">
              {snapshot ? `${snapshot.pendingEscrowUsdc} USDC` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-400">
            {snapshot
              ? `${snapshot.pendingEscrowCount} open Soroban batch(es)`
              : "Soroban smart contract vaults"}
          </CardContent>
        </Card>
      </div>

      {/* Quick Action + Infrastructure Health */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 bg-gradient-to-br from-[#0D1936] via-[#0A1226] to-[#081326] border-blue-500/30">
          <CardHeader>
            <div className="flex items-center gap-2 text-cyan-400 text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="h-4 w-4" />
              Quick Launch
            </div>
            <CardTitle className="text-xl text-white">
              Prepare a bulk payout in natural language or manual mode
            </CardTitle>
            <CardDescription className="text-slate-300 text-sm">
              Describe your split (e.g. &ldquo;Distribute 5,000 USDC among five
              contributors...&rdquo;), let OrbitSplit validate exact stroop
              allocations, and sign with Varial when ready.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/create?mode=ai">
              <Button>
                <Sparkles className="h-4 w-4" />
                Start with AI Assistant
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/create?mode=manual">
              <Button variant="secondary">
                <Send className="h-4 w-4" />
                Manual Split Builder
              </Button>
            </Link>
            {!connected && (
              <Button variant="outline" onClick={() => void connect()}>
                Connect Varial Wallet
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              Testnet Infrastructure Status
            </CardTitle>
            <CardDescription>
              Live connectivity & service readiness
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <StatusRow
              label="Horizon Testnet"
              ok={health?.horizonReachable ?? false}
              okText="Connected"
              failText="Checking..."
            />
            <StatusRow
              label="Soroban RPC"
              ok={health?.rpcReachable ?? false}
              okText="Connected"
              failText="Checking..."
            />
            <StatusRow
              label="Escrow Contract"
              ok={health?.escrowContractConfigured ?? false}
              okText={
                health?.escrowContractId
                  ? shortenAddress(health.escrowContractId, 5)
                  : "Configured"
              }
              failText="Not deployed"
            />
            <StatusRow
              label="AI Parser"
              ok={health?.aiConfigured ?? false}
              okText="Key Ready"
              failText="Manual mode ready"
            />
            <StatusRow
              label="Persistence"
              ok={true}
              okText={
                health?.storageMode === "supabase"
                  ? "Supabase Postgres"
                  : "Local Dev Store"
              }
              failText="Local"
            />
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions & Active Escrow */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>
                Verified Stellar Testnet direct payments & escrow operations
              </CardDescription>
            </div>
            <Link
              href="/history"
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
            >
              View all <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {error ? (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
                {error}
              </div>
            ) : loading && !snapshot ? (
              <div className="space-y-2.5 py-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-12 rounded-xl bg-slate-800/40 animate-pulse"
                  />
                ))}
              </div>
            ) : !snapshot || snapshot.recentTransactions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center">
                <p className="text-sm font-medium text-slate-300">
                  No Testnet transactions recorded yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Create a direct payment or Soroban escrow batch to see
                  verified on-chain hashes here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="pb-2.5 font-medium">Distribution</th>
                      <th className="pb-2.5 font-medium">Type</th>
                      <th className="pb-2.5 font-medium">Amount</th>
                      <th className="pb-2.5 font-medium">Status</th>
                      <th className="pb-2.5 font-medium text-right">Explorer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {snapshot.recentTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-900/40">
                        <td className="py-3 pr-3">
                          <div className="font-medium text-slate-100">
                            {tx.distributionTitle || "Stellar Transaction"}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatDateTime(tx.createdAt)}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <Badge variant="neutral">
                            {tx.txType.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className="py-3 pr-3 font-mono tabular-nums text-slate-200">
                          {tx.totalAmount} {tx.assetCode}
                        </td>
                        <td className="py-3 pr-3">
                          <Badge
                            variant={
                              tx.status === "confirmed"
                                ? "success"
                                : tx.status === "failed"
                                ? "destructive"
                                : "warning"
                            }
                          >
                            {tx.status}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <a
                            href={getExplorerTxUrl(tx.txHash)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-cyan-400 hover:text-cyan-300"
                          >
                            {shortenAddress(tx.txHash, 5)}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Escrow Batches</CardTitle>
              <CardDescription>Tracked Soroban vaults</CardDescription>
            </div>
            <Link
              href="/escrow"
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
            >
              Manage <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {!snapshot || snapshot.escrowBatches.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                No escrow batches tracked yet. Launch an Escrow Distribution or
                look up any batch ID on the Escrow page.
              </div>
            ) : (
              <div className="space-y-3">
                {snapshot.escrowBatches.slice(0, 4).map((b) => (
                  <Link
                    key={b.id}
                    href={`/escrow?batchId=${b.batchId}`}
                    className="block rounded-xl border border-slate-800 bg-slate-900/50 p-3 hover:border-cyan-500/40 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-100 text-xs">
                        Batch #{b.batchId} {b.label ? `• ${b.label}` : ""}
                      </span>
                      <Badge
                        variant={
                          b.status === "completed"
                            ? "success"
                            : b.status === "released" ||
                              b.status === "partially_claimed"
                            ? "cyan"
                            : b.status === "refunded"
                            ? "neutral"
                            : "warning"
                        }
                      >
                        {b.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                      <span>
                        Funded:{" "}
                        {formatStroops(BigInt(b.totalFundedStroops))}{" "}
                        {b.assetCode}
                      </span>
                      <span>
                        Claimed: {formatStroops(BigInt(b.claimedStroops))}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function StatusRow({
  label,
  ok,
  okText,
  failText,
}: {
  label: string;
  ok: boolean;
  okText: string;
  failText: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-2">
      <span className="text-slate-300">{label}</span>
      <span className="inline-flex items-center gap-1.5 font-medium">
        {ok ? (
          <>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-emerald-300">{okText}</span>
          </>
        ) : (
          <span className="text-amber-300">{failText}</span>
        )}
      </span>
    </div>
  );
}
