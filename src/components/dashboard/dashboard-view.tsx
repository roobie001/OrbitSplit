"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Coins,
  ExternalLink,
  Layers,
  Lock,
  PlusCircle,
  RefreshCw,
  Send,
  Sparkles,
  Wallet,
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
  const { address, connected, authenticated, authenticating, balances, connect, authenticate } =
    useWallet();
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checklistDismissed, setChecklistDismissed] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const healthRes = await fetch("/api/health", { cache: "no-store" });
      if (healthRes.ok) {
        setHealth((await healthRes.json()) as HealthStatus);
      }

      if (!authenticated || !address) {
        setSnapshot(null);
        return;
      }

      const distRes = await fetch(
        `/api/distributions?wallet=${encodeURIComponent(address)}`,
        { cache: "no-store" }
      );
      if (distRes.status === 401 || distRes.status === 403) {
        setSnapshot(null);
        return;
      }
      if (!distRes.ok) {
        throw new Error("Failed to load dashboard metrics.");
      }
      const distData = (await distRes.json()) as DashboardSnapshot;
      setSnapshot(distData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [address, authenticated]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setLoading(true);
      try {
        const healthRes = await fetch("/api/health", { cache: "no-store" });
        if (active && healthRes.ok) {
          setHealth((await healthRes.json()) as HealthStatus);
        }
        if (!authenticated || !address) {
          if (active) {
            setSnapshot(null);
            setError(null);
          }
          return;
        }
        const distRes = await fetch(
          `/api/distributions?wallet=${encodeURIComponent(address)}`,
          { cache: "no-store" }
        );
        if (!active) return;
        if (distRes.status === 401 || distRes.status === 403) {
          setSnapshot(null);
          setError(null);
          return;
        }
        if (!distRes.ok) {
          throw new Error("Failed to load dashboard metrics.");
        }
        const distData = (await distRes.json()) as DashboardSnapshot;
        if (active) {
          setSnapshot(distData);
          setError(null);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load dashboard."
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [address, authenticated]);

  const hasDistributedBefore = Boolean(snapshot && snapshot.distributionCount > 0);
  const showGettingStarted = !checklistDismissed && (!connected || !hasDistributedBefore);
  const accountFunded = Boolean(balances?.exists);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Treasury &amp; Distributions
            </h1>
            <Badge variant="cyan">Stellar Testnet</Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Prepare payouts in plain language or manual mode, review exact
            amounts, and sign with Varial.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {connected && !authenticated && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void authenticate()}
              disabled={authenticating}
            >
              {authenticating ? "Verifying..." : "Verify Session"}
            </Button>
          )}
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

      {connected && !authenticated && (
        <div className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-slate-700 sm:flex-row sm:items-center sm:justify-between">
          <span>
            Wallet connected. Sign the zero-fee verification challenge in Varial
            to unlock your private dashboard metrics and distribution history.
          </span>
          <Button
            size="sm"
            onClick={() => void authenticate()}
            disabled={authenticating}
            className="shrink-0"
          >
            {authenticating ? "Verifying..." : "Verify Wallet Session"}
          </Button>
        </div>
      )}

      {/* First-Time User Quick-Start Checklist */}
      {showGettingStarted && (
        <Card className="border-blue-200 bg-gradient-to-r from-blue-50/70 via-white to-indigo-50/50">
          <CardHeader className="flex flex-row items-start justify-between gap-4 pb-2">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">
                First time here? Send a Testnet split in 3 steps
              </CardTitle>
              <CardDescription>
                Everything runs on Stellar Testnet with zero real-money risk.
              </CardDescription>
            </div>
            <button
              type="button"
              onClick={() => setChecklistDismissed(true)}
              className="text-xs font-medium text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              Dismiss
            </button>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3 pt-1">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start gap-3">
              {connected ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <Circle className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900">
                  1. Connect Varial Wallet
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {connected && address
                    ? `Connected as ${shortenAddress(address, 4)}`
                    : "Switch Varial to Testnet and connect."}
                </p>
                {!connected && (
                  <button
                    type="button"
                    onClick={() => void connect()}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Connect now
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start gap-3">
              {accountFunded ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <Circle className="h-5 w-5 text-slate-300 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900">
                  2. Fund Testnet XLM
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {accountFunded
                    ? `${Number(balances?.xlmBalance || 0).toLocaleString()} XLM ready for payouts & fees.`
                    : "Use the top-bar Friendbot button once connected."}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-start gap-3">
              {hasDistributedBefore ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <Circle className="h-5 w-5 text-slate-300 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900">
                  3. Create Your First Split
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Pay immediately or lock funds in Soroban escrow.
                </p>
                <Link
                  href="/create"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  Open builder <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="font-medium text-slate-500">
                Total Distributed
              </CardDescription>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Coins className="h-4 w-4" />
              </span>
            </div>
            <CardTitle className="text-2xl font-bold tabular-nums text-slate-900">
              {snapshot ? `${snapshot.totalDistributedUsdc} USDC` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500 tabular-nums">
            {snapshot && Number(snapshot.totalDistributedXlm) > 0
              ? `+ ${snapshot.totalDistributedXlm} XLM distributed`
              : "Verified on Stellar Testnet"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="font-medium text-slate-500">
                Total Distributions
              </CardDescription>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Layers className="h-4 w-4" />
              </span>
            </div>
            <CardTitle className="text-2xl font-bold tabular-nums text-slate-900">
              {snapshot ? snapshot.distributionCount : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500">
            Direct payouts &amp; escrow batches
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="font-medium text-slate-500">
                Active Distributions
              </CardDescription>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Activity className="h-4 w-4" />
              </span>
            </div>
            <CardTitle className="text-2xl font-bold tabular-nums text-slate-900">
              {snapshot ? snapshot.activeDistributionsCount : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500">
            Awaiting approval, release, or claims
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardDescription className="font-medium text-slate-500">
                Pending Escrow
              </CardDescription>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                <Lock className="h-4 w-4" />
              </span>
            </div>
            <CardTitle className="text-2xl font-bold tabular-nums text-slate-900">
              {snapshot ? `${snapshot.pendingEscrowUsdc} USDC` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500">
            {snapshot
              ? `${snapshot.pendingEscrowCount} open Soroban batch(es)`
              : "Soroban smart contract vaults"}
          </CardContent>
        </Card>
      </div>

      {/* Quick Launch + Active Escrow */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 bg-gradient-to-br from-white via-white to-blue-50/60 border-blue-200/70">
          <CardHeader>
            <div className="inline-flex items-center gap-1.5 text-indigo-600 text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="h-4 w-4" />
              Quick Launch
            </div>
            <CardTitle className="text-xl text-slate-900">
              Start a multi-recipient payout in seconds
            </CardTitle>
            <CardDescription className="text-slate-600 text-sm">
              Describe your split in plain English (e.g. &ldquo;Distribute
              5,000 USDC among five contributors...&rdquo;) or enter fixed /
              percentage rows manually. You always review and approve before
              funds move.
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
              <Button variant="outline">
                <Send className="h-4 w-4" />
                Manual Split Builder
              </Button>
            </Link>
            {!connected && (
              <Button variant="secondary" onClick={() => void connect()}>
                Connect Varial Wallet
              </Button>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Escrow Batches</CardTitle>
              <CardDescription>Open &amp; recent Soroban vaults</CardDescription>
            </div>
            <Link
              href="/escrow"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
            >
              Manage <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {!snapshot || snapshot.escrowBatches.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                No escrow batches tracked yet. Launch an Escrow Distribution or
                look up any Batch ID in{" "}
                <Link href="/escrow" className="text-blue-600 font-medium hover:underline">
                  Escrow Management
                </Link>
                .
              </div>
            ) : (
              <div className="space-y-2.5">
                {snapshot.escrowBatches.slice(0, 4).map((b) => (
                  <Link
                    key={b.id}
                    href={`/escrow?batchId=${b.batchId}`}
                    className="block rounded-xl border border-slate-200 bg-slate-50/70 p-3 hover:border-blue-300 hover:bg-white transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 text-xs truncate">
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
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                      <span>
                        Funded: {formatStroops(BigInt(b.totalFundedStroops))}{" "}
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

      {/* Recent Transactions */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Transactions</CardTitle>
            <CardDescription>
              Verified Stellar Testnet payouts and Soroban escrow invocations
            </CardDescription>
          </div>
          <Link
            href="/history"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
          >
            View all <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        <CardContent>
          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
              {error}
            </div>
          ) : loading && !snapshot ? (
            <div className="space-y-2.5 py-4">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-12 rounded-xl bg-slate-100 animate-pulse"
                />
              ))}
            </div>
          ) : !snapshot || snapshot.recentTransactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">
                No Testnet transactions recorded yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Create a Direct or Soroban Escrow distribution to see verified
                ledger hashes here.
              </p>
              <Link href="/create" className="inline-block mt-4">
                <Button size="sm">Create your first distribution</Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-2.5 font-semibold">Distribution</th>
                    <th className="pb-2.5 font-semibold">Type</th>
                    <th className="pb-2.5 font-semibold">Amount</th>
                    <th className="pb-2.5 font-semibold">Status</th>
                    <th className="pb-2.5 font-semibold text-right">Explorer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {snapshot.recentTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-slate-900">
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
                      <td className="py-3 pr-3 font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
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
                          className="inline-flex items-center gap-1 font-mono font-medium text-blue-600 hover:text-blue-700"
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

      {/* Compact System Diagnostics Footer Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="font-medium text-slate-600">
          Testnet Network &amp; Services
        </span>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <StatusPill
            label="Horizon"
            ok={health?.horizonReachable ?? false}
            text={health?.horizonReachable ? "Connected" : "Checking"}
          />
          <StatusPill
            label="Soroban RPC"
            ok={health?.rpcReachable ?? false}
            text={health?.rpcReachable ? "Connected" : "Checking"}
          />
          <StatusPill
            label="Escrow"
            ok={health?.escrowContractConfigured ?? false}
            text={
              health?.escrowContractId
                ? shortenAddress(health.escrowContractId, 4)
                : "Unset"
            }
          />
          <StatusPill
            label="AI Parser"
            ok={health?.aiConfigured ?? false}
            text={health?.aiConfigured ? "Ready" : "Manual mode"}
          />
          <StatusPill
            label="Storage"
            ok={true}
            text={
              health?.storageMode === "supabase" ? "Supabase" : "Local Store"
            }
          />
        </div>
      </div>
    </div>
  );
}

function StatusPill({
  label,
  ok,
  text,
}: {
  label: string;
  ok: boolean;
  text: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-slate-600">
      <span
        className={`h-2 w-2 rounded-full ${
          ok ? "bg-emerald-500" : "bg-amber-400"
        }`}
      />
      <span className="text-slate-500">{label}:</span>
      <span className="font-medium text-slate-800">{text}</span>
    </span>
  );
}
