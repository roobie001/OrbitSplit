"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  History,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useWallet } from "@/components/providers/wallet-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { TransactionRecord } from "@/lib/db/types";
import { getExplorerTxUrl } from "@/lib/stellar/config";
import { formatDateTime, shortenAddress } from "@/lib/utils";

export function HistoryView() {
  const { address, connected, authenticated, authenticating, connect, authenticate } =
    useWallet();
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [verifyingHash, setVerifyingHash] = useState<string | null>(null);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!authenticated || !address) {
      setTransactions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(
        `/api/transactions?wallet=${encodeURIComponent(address)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          transactions: TransactionRecord[];
        };
        setTransactions(data.transactions || []);
      } else {
        setTransactions([]);
      }
    } finally {
      setLoading(false);
    }
  }, [address, authenticated]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!authenticated || !address) {
        if (active) {
          setTransactions([]);
          setLoading(false);
        }
        return;
      }
      if (active) setLoading(true);
      try {
        const res = await fetch(
          `/api/transactions?wallet=${encodeURIComponent(address)}`,
          { cache: "no-store" }
        );
        if (!active) return;
        if (!res.ok) {
          setTransactions([]);
          return;
        }
        const data = (await res.json()) as {
          transactions: TransactionRecord[];
        };
        if (active) setTransactions(data.transactions || []);
      } catch {
        // non-fatal
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [address, authenticated]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter !== "all" && tx.status !== statusFilter) return false;
      if (!q) return true;
      return (
        tx.txHash.toLowerCase().includes(q) ||
        (tx.distributionTitle || "").toLowerCase().includes(q) ||
        tx.txType.toLowerCase().includes(q)
      );
    });
  }, [search, statusFilter, transactions]);

  const handleVerifyOnHorizon = async (tx: TransactionRecord) => {
    setVerifyingHash(tx.txHash);
    setVerifyMessage(null);
    try {
      const res = await fetch("/api/transactions/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txHash: tx.txHash }),
      });
      const data = (await res.json()) as {
        verification?: {
          found: boolean;
          confirmed: boolean;
          successful: boolean;
          ledger?: number;
          feeCharged?: string;
        };
        error?: string;
      };
      if (!res.ok || !data.verification) {
        throw new Error(data.error || "Verification request failed.");
      }

      const v = data.verification;
      if (v.found) {
        await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            distributionId: tx.distributionId,
            distributionTitle: tx.distributionTitle,
            ownerWallet: tx.ownerWallet,
            txHash: tx.txHash,
            txType: tx.txType,
            assetCode: tx.assetCode,
            totalAmount: tx.totalAmount,
            recipientCount: tx.recipientCount,
            status: v.successful ? "confirmed" : "failed",
            ledger: v.ledger ?? null,
            feeCharged: v.feeCharged ?? null,
            verifiedAt: new Date().toISOString(),
          }),
        });
        await loadHistory();
        setVerifyMessage(
          `Verified ${shortenAddress(tx.txHash, 6)} on Stellar Testnet ledger #${v.ledger ?? "N/A"} (${v.successful ? "SUCCESS" : "FAILED"}).`
        );
      } else {
        setVerifyMessage(
          `Transaction ${shortenAddress(tx.txHash, 6)} was not found on Horizon Testnet yet.`
        );
      }
    } catch (err) {
      setVerifyMessage(
        err instanceof Error ? err.message : "Failed to verify transaction."
      );
    } finally {
      setVerifyingHash(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Transaction History
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Audit direct payouts and Soroban escrow invocations with live
            Horizon verification and Stellar Explorer links.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          {!connected ? (
            <Button size="sm" onClick={() => void connect()}>
              Connect Varial
            </Button>
          ) : !authenticated ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void authenticate()}
              disabled={authenticating}
            >
              {authenticating ? "Verifying..." : "Verify Session"}
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadHistory()}
            disabled={loading}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by distribution name or tx hash..."
                className="pl-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {["all", "confirmed", "submitted", "failed"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                    statusFilter === st
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {verifyMessage && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
              <span>{verifyMessage}</span>
            </div>
          )}

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-12 rounded-xl bg-slate-100 animate-pulse"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center">
              <History className="h-8 w-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-800">
                No transactions match your filter
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Execute a distribution on Stellar Testnet to populate this
                audit ledger.
              </p>
              <Link href="/create" className="inline-block mt-4">
                <Button size="sm">Create Distribution</Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-2.5 font-semibold">Distribution</th>
                    <th className="pb-2.5 font-semibold">Date</th>
                    <th className="pb-2.5 font-semibold">Amount</th>
                    <th className="pb-2.5 font-semibold">Recipients</th>
                    <th className="pb-2.5 font-semibold">Payment Mode</th>
                    <th className="pb-2.5 font-semibold">Status</th>
                    <th className="pb-2.5 font-semibold">Tx Hash</th>
                    <th className="pb-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                        {tx.distributionTitle || "Stellar Transaction"}
                      </td>
                      <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td className="py-3 pr-3 font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {tx.totalAmount} {tx.assetCode}
                      </td>
                      <td className="py-3 pr-3 tabular-nums text-slate-600 whitespace-nowrap">
                        {tx.recipientCount}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <Badge variant="neutral">
                          {tx.txType === "direct_payment"
                            ? "Direct"
                            : tx.txType.replace("_", " ")}
                        </Badge>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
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
                      <td className="py-3 pr-3 font-mono text-slate-600 whitespace-nowrap">
                        {shortenAddress(tx.txHash, 6)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap space-x-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleVerifyOnHorizon(tx)}
                          disabled={verifyingHash === tx.txHash}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                          {verifyingHash === tx.txHash
                            ? "Verifying..."
                            : "Verify"}
                        </Button>
                        <a
                          href={getExplorerTxUrl(tx.txHash)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700"
                        >
                          Explorer <ExternalLink className="h-3 w-3" />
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
    </div>
  );
}
