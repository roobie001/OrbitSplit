"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Unlock,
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
import { Input } from "@/components/ui/input";
import { formatStroops } from "@/lib/allocation/money";
import type { EscrowBatchRecord } from "@/lib/db/types";
import {
  getExplorerAccountUrl,
  getExplorerContractUrl,
  getExplorerTxUrl,
  STELLAR_CONFIG,
} from "@/lib/stellar/config";
import {
  buildClaimBatchTx,
  buildRefundBatchTx,
  buildReleaseBatchTx,
  fetchOnChainEscrowBatch,
  submitAndConfirmSorobanTx,
  type OnChainEscrowBatch,
} from "@/lib/stellar/escrow-client";
import { signWithVarial } from "@/lib/stellar/wallet";
import { formatDateTime, shortenAddress } from "@/lib/utils";

export function EscrowView() {
  const searchParams = useSearchParams();
  const initialBatchId = searchParams.get("batchId") || "";

  const {
    connected,
    authenticated,
    address,
    networkMismatch,
    connect,
    refreshBalances,
  } = useWallet();

  const [trackedBatches, setTrackedBatches] = useState<EscrowBatchRecord[]>([]);
  const [batchIdInput, setBatchIdInput] = useState(initialBatchId);
  const [activeBatch, setActiveBatch] = useState<OnChainEscrowBatch | null>(
    null
  );
  const [loadingList, setLoadingList] = useState(true);
  const [loadingOnChain, setLoadingOnChain] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<{
    text: string;
    txHash: string;
  } | null>(null);

  const [nowSec, setNowSec] = useState<number>(0);

  const contractId = STELLAR_CONFIG.escrowContractId;

  const loadTrackedBatches = useCallback(async () => {
    if (!authenticated || !address) {
      setTrackedBatches([]);
      setLoadingList(false);
      return;
    }
    setLoadingList(true);
    try {
      const res = await fetch(
        `/api/escrow?wallet=${encodeURIComponent(address)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as { batches: EscrowBatchRecord[] };
        setTrackedBatches(data.batches || []);
      } else {
        setTrackedBatches([]);
      }
    } catch {
      // non-fatal
    } finally {
      setLoadingList(false);
    }
  }, [address, authenticated]);

  const inspectBatchOnChain = useCallback(
    async (idToInspect: number) => {
      if (!contractId) {
        setError(
          "NEXT_PUBLIC_ESCROW_CONTRACT_ID is not configured yet. Deploy the Soroban escrow contract first."
        );
        return;
      }
      setLoadingOnChain(true);
      setError(null);
      try {
        const onChain = await fetchOnChainEscrowBatch(idToInspect, {
          contractId,
          readerAddress: address || undefined,
        });
        setActiveBatch(onChain);
        setBatchIdInput(String(idToInspect));
        setNowSec(Math.floor(Date.now() / 1000));

        if (authenticated && address && onChain.owner === address) {
          await fetch("/api/escrow", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contractId: onChain.contractId,
              batchId: onChain.batchId,
              ownerWallet: onChain.owner,
              tokenAddress: onChain.token,
              assetCode:
                onChain.token === STELLAR_CONFIG.usdcSacAddress ? "USDC" : "XLM",
              label: onChain.label || `Batch #${onChain.batchId}`,
              totalFundedStroops: onChain.totalFundedStroops.toString(),
              claimedStroops: onChain.totalClaimedStroops.toString(),
              refundedStroops: onChain.totalRefundedStroops.toString(),
              status: onChain.lifecycle,
              expiryTimestamp: new Date(
                onChain.expiryTimestamp * 1000
              ).toISOString(),
            }),
          }).catch(() => {});
          await loadTrackedBatches();
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : `Failed to inspect batch #${idToInspect} on Soroban.`
        );
      } finally {
        setLoadingOnChain(false);
      }
    },
    [address, authenticated, contractId, loadTrackedBatches]
  );

  useEffect(() => {
    let active = true;
    const updateClock = () => setNowSec(Math.floor(Date.now() / 1000));
    const timer = setInterval(updateClock, 15000);
    const initTimer = setTimeout(updateClock, 0);

    const loadTracked = async () => {
      if (!authenticated || !address) {
        if (active) {
          setTrackedBatches([]);
          setLoadingList(false);
        }
        return;
      }
      if (active) setLoadingList(true);
      try {
        const res = await fetch(
          `/api/escrow?wallet=${encodeURIComponent(address)}`,
          { cache: "no-store" }
        );
        if (!active) return;
        if (!res.ok) {
          setTrackedBatches([]);
          return;
        }
        const data = (await res.json()) as { batches: EscrowBatchRecord[] };
        if (active) setTrackedBatches(data.batches || []);
      } catch {
        // non-fatal
      } finally {
        if (active) setLoadingList(false);
      }
    };
    void loadTracked();

    if (initialBatchId && /^\d+$/.test(initialBatchId) && contractId) {
      fetchOnChainEscrowBatch(Number(initialBatchId), {
        contractId,
        readerAddress: address || undefined,
      })
        .then((onChain) => {
          if (!active) return;
          setActiveBatch(onChain);
          setBatchIdInput(initialBatchId);
          setNowSec(Math.floor(Date.now() / 1000));
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(
            err instanceof Error
              ? err.message
              : `Failed to inspect batch #${initialBatchId} on Soroban.`
          );
        });
    }

    return () => {
      active = false;
      clearInterval(timer);
      clearTimeout(initTimer);
    };
  }, [address, authenticated, contractId, initialBatchId]);

  const handleLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(batchIdInput.trim());
    if (!Number.isInteger(num) || num <= 0) {
      setError("Enter a valid positive integer Batch ID.");
      return;
    }
    void inspectBatchOnChain(num);
  };

  const runEscrowAction = async (action: "release" | "claim" | "refund") => {
    if (!activeBatch) return;
    if (!connected || !address) {
      setError("Connect your Varial wallet first.");
      return;
    }
    if (networkMismatch) {
      setError("Switch Varial to Stellar Testnet before signing.");
      return;
    }

    setActionLoading(action);
    setError(null);
    setSuccessMsg(null);

    try {
      let preparedXdr = "";
      let txType: "escrow_release" | "escrow_claim" | "escrow_refund" =
        "escrow_release";
      let amountDisplay = activeBatch.totalFundedFormatted;

      if (action === "release") {
        preparedXdr = await buildReleaseBatchTx({
          ownerAddress: address,
          batchId: activeBatch.batchId,
        });
        txType = "escrow_release";
      } else if (action === "claim") {
        const myAlloc = activeBatch.recipients.find(
          (r) => r.recipient === address
        );
        amountDisplay =
          myAlloc?.amountFormatted || activeBatch.remainingFormatted;
        preparedXdr = await buildClaimBatchTx({
          recipientAddress: address,
          batchId: activeBatch.batchId,
        });
        txType = "escrow_claim";
      } else {
        amountDisplay = activeBatch.remainingFormatted;
        preparedXdr = await buildRefundBatchTx({
          ownerAddress: address,
          batchId: activeBatch.batchId,
        });
        txType = "escrow_refund";
      }

      const { signedTxXdr } = await signWithVarial(preparedXdr, address);
      const submission = await submitAndConfirmSorobanTx(signedTxXdr);

      const assetCode =
        activeBatch.token === STELLAR_CONFIG.usdcSacAddress ? "USDC" : "XLM";

      if (authenticated) {
        await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            distributionTitle:
              activeBatch.label || `Escrow Batch #${activeBatch.batchId}`,
            ownerWallet: address,
            txHash: submission.txHash,
            txType,
            assetCode,
            totalAmount: amountDisplay,
            recipientCount:
              action === "claim" ? 1 : activeBatch.recipientCount,
            status:
              submission.confirmed && submission.successful
                ? "confirmed"
                : "failed",
            ledger: submission.ledger ?? null,
            verifiedAt:
              submission.confirmed && submission.successful
                ? new Date().toISOString()
                : null,
          }),
        }).catch(() => {});
      }

      if (!submission.confirmed || !submission.successful) {
        throw new Error(submission.error || "Soroban transaction failed.");
      }

      setSuccessMsg({
        text:
          action === "release"
            ? `Batch #${activeBatch.batchId} released! Recipients can now claim.`
            : action === "claim"
            ? `Claimed ${amountDisplay} ${assetCode} from Batch #${activeBatch.batchId}.`
            : `Refunded ${amountDisplay} ${assetCode} unclaimed balance to owner.`,
        txHash: submission.txHash,
      });

      await Promise.all([
        inspectBatchOnChain(activeBatch.batchId),
        refreshBalances(),
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Escrow contract action failed."
      );
    } finally {
      setActionLoading(null);
    }
  };

  const isOwner = Boolean(
    activeBatch && address && activeBatch.owner === address
  );
  const myRecipientRow = activeBatch?.recipients.find(
    (r) => r.recipient === address
  );
  const isExpired = Boolean(activeBatch && nowSec > activeBatch.expiryTimestamp);
  const canRelease = Boolean(
    activeBatch &&
      isOwner &&
      !activeBatch.released &&
      !activeBatch.refunded &&
      !isExpired
  );
  const canClaim = Boolean(
    activeBatch &&
      myRecipientRow &&
      !myRecipientRow.claimed &&
      activeBatch.released &&
      !activeBatch.refunded &&
      !isExpired
  );
  const canRefund = Boolean(
    activeBatch &&
      isOwner &&
      !activeBatch.refunded &&
      isExpired &&
      activeBatch.remainingStroops > 0n
  );

  const roleHint = !activeBatch
    ? null
    : !connected
    ? `Viewing in read-only mode. Connect the batch owner (${shortenAddress(activeBatch.owner, 4)}) to release or refund, or a recipient wallet to claim.`
    : isOwner
    ? activeBatch.refunded
      ? "Connected as Batch Owner. This batch has been refunded."
      : !activeBatch.released && !isExpired
      ? "Connected as Batch Owner. Click Release Batch so recipients can claim their funds."
      : isExpired && activeBatch.remainingStroops > 0n
      ? "Connected as Batch Owner. The claim window expired—you can refund the remaining balance."
      : activeBatch.remainingStroops === 0n
      ? "Connected as Batch Owner. All funds in this batch have been claimed."
      : "Connected as Batch Owner. Batch is released and awaiting recipient claims."
    : myRecipientRow
    ? myRecipientRow.claimed
      ? `Connected as Recipient. Your ${myRecipientRow.amountFormatted} allocation is already claimed.`
      : activeBatch.released && !isExpired
      ? `Connected as Recipient. Your ${myRecipientRow.amountFormatted} allocation is ready to claim.`
      : isExpired
      ? "Connected as Recipient. The claim window for this batch has expired."
      : "Connected as Recipient. Waiting for the batch owner to release funds."
    : `Connected as ${shortenAddress(address || "", 4)} (observer). Connect the batch owner or a listed recipient wallet to execute actions.`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Soroban Escrow Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Inspect live contract batches, release locked funds, claim recipient
            allocations, or refund expired unclaimed balances.
          </p>
        </div>

        {contractId ? (
          <a
            href={getExplorerContractUrl(contractId)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono font-medium text-blue-700 hover:border-blue-300 shadow-2xs self-start"
          >
            Contract: {shortenAddress(contractId, 6)}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : (
          <Badge variant="warning">Escrow Contract ID not configured</Badge>
        )}
      </div>

      {/* Batch Lookup Bar */}
      <Card>
        <CardContent className="pt-5 space-y-3">
          <form
            onSubmit={handleLookupSubmit}
            className="flex flex-col sm:flex-row gap-3"
          >
            <div className="flex-1">
              <Input
                value={batchIdInput}
                onChange={(e) => setBatchIdInput(e.target.value)}
                placeholder="Enter Soroban Escrow Batch ID (e.g. 1) to inspect live on-chain state..."
                inputMode="numeric"
              />
            </div>
            <Button type="submit" disabled={loadingOnChain || !contractId}>
              {loadingOnChain ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Querying Soroban...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Inspect On-Chain Batch
                </>
              )}
            </Button>
          </form>
          {!activeBatch && contractId && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Quick try:</span>
              <button
                type="button"
                onClick={() => void inspectBatchOnChain(1)}
                className="font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
              >
                Inspect live Testnet Batch #1
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-center gap-2.5">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            {successMsg.text}
          </span>
          <a
            href={getExplorerTxUrl(successMsg.txHash)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-mono font-semibold text-blue-700 underline"
          >
            View Tx {shortenAddress(successMsg.txHash, 5)}
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      {/* Active On-Chain Batch Inspector */}
      {activeBatch && (
        <Card className="border-blue-200">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <CardTitle className="text-lg">
                  Batch #{activeBatch.batchId}{" "}
                  {activeBatch.label ? `• ${activeBatch.label}` : ""}
                </CardTitle>
                <Badge
                  variant={
                    activeBatch.lifecycle === "completed"
                      ? "success"
                      : activeBatch.lifecycle === "released" ||
                        activeBatch.lifecycle === "partially_claimed"
                      ? "cyan"
                      : activeBatch.lifecycle === "refunded"
                      ? "neutral"
                      : "warning"
                  }
                >
                  {activeBatch.lifecycle.replace("_", " ")}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                Owner:{" "}
                <a
                  href={getExplorerAccountUrl(activeBatch.owner)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono font-medium text-blue-700 hover:underline"
                >
                  {shortenAddress(activeBatch.owner, 6)}
                </a>{" "}
                • Expiry: {formatDateTime(activeBatch.expiryTimestamp * 1000)}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void inspectBatchOnChain(activeBatch.batchId)}
                disabled={loadingOnChain}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    loadingOnChain ? "animate-spin" : ""
                  }`}
                />
                Sync Chain
              </Button>

              {!connected && (
                <Button size="sm" onClick={() => void connect()}>
                  Connect Varial to Act
                </Button>
              )}

              {canRelease && (
                <Button
                  size="sm"
                  onClick={() => void runEscrowAction("release")}
                  disabled={actionLoading !== null}
                >
                  {actionLoading === "release" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" />
                  )}
                  Release Batch
                </Button>
              )}

              {canClaim && (
                <Button
                  size="sm"
                  variant="success"
                  onClick={() => void runEscrowAction("claim")}
                  disabled={actionLoading !== null}
                >
                  {actionLoading === "claim" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  Claim {myRecipientRow?.amountFormatted}
                </Button>
              )}

              {canRefund && (
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => void runEscrowAction("refund")}
                  disabled={actionLoading !== null}
                >
                  {actionLoading === "refund" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="h-3.5 w-3.5" />
                  )}
                  Refund Unclaimed ({activeBatch.remainingFormatted})
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {roleHint && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900 flex items-start gap-2">
                <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                <span>{roleHint}</span>
              </div>
            )}

            <div className="grid gap-3 grid-cols-2 lg:grid-cols-5 text-xs">
              <MetricBox
                label="Total Funded"
                value={activeBatch.totalFundedFormatted}
              />
              <MetricBox
                label="Release Status"
                value={activeBatch.released ? "Released" : "Locked (Pending)"}
              />
              <MetricBox
                label="Claimed"
                value={`${activeBatch.totalClaimedFormatted} (${activeBatch.claimedCount}/${activeBatch.recipientCount})`}
              />
              <MetricBox
                label="Remaining"
                value={activeBatch.remainingFormatted}
              />
              <MetricBox
                label="Refunded"
                value={activeBatch.totalRefundedFormatted}
              />
            </div>

            <div>
              <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Recipient Claim Statuses
              </h4>
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">
                          Recipient Address
                        </th>
                        <th className="px-4 py-2.5 font-semibold text-right">
                          Allocation
                        </th>
                        <th className="px-4 py-2.5 font-semibold text-right">
                          Claim Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeBatch.recipients.map((rec) => {
                        const isMe = address && rec.recipient === address;
                        return (
                          <tr
                            key={rec.recipient}
                            className="hover:bg-slate-50/80"
                          >
                            <td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap">
                              <span className="inline-flex items-center gap-2">
                                {rec.recipient}
                                {isMe && <Badge variant="cyan">You</Badge>}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-blue-700 whitespace-nowrap">
                              {rec.amountFormatted}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              {rec.claimed ? (
                                <Badge variant="success">Claimed</Badge>
                              ) : activeBatch.refunded ? (
                                <Badge variant="neutral">Refunded</Badge>
                              ) : activeBatch.released ? (
                                <Badge variant="cyan">Claimable</Badge>
                              ) : (
                                <Badge variant="warning">
                                  Awaiting Release
                                </Badge>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tracked Escrow Batches List */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-indigo-600" />
              Tracked Escrow Batches
            </CardTitle>
            <CardDescription>
              Select any batch to sync live state from the Soroban contract
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadTrackedBatches()}
            disabled={loadingList}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingList ? "animate-spin" : ""}`}
            />
            Refresh List
          </Button>
        </CardHeader>
        <CardContent>
          {trackedBatches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-500">
              No escrow batches recorded yet. Create an Escrow Distribution or
              enter an existing Batch ID above to inspect it on-chain.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="pb-2.5 font-semibold">Batch</th>
                    <th className="pb-2.5 font-semibold">Owner</th>
                    <th className="pb-2.5 font-semibold">Funded</th>
                    <th className="pb-2.5 font-semibold">Claimed</th>
                    <th className="pb-2.5 font-semibold">Expiry</th>
                    <th className="pb-2.5 font-semibold">Status</th>
                    <th className="pb-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trackedBatches.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          #{b.batchId} {b.label ? `• ${b.label}` : ""}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-500 whitespace-nowrap">
                        {shortenAddress(b.ownerWallet, 5)}
                      </td>
                      <td className="py-3 pr-3 font-mono font-medium tabular-nums text-slate-900 whitespace-nowrap">
                        {formatStroops(BigInt(b.totalFundedStroops))}{" "}
                        {b.assetCode}
                      </td>
                      <td className="py-3 pr-3 font-mono font-semibold tabular-nums text-blue-700 whitespace-nowrap">
                        {formatStroops(BigInt(b.claimedStroops))} {b.assetCode}
                      </td>
                      <td className="py-3 pr-3 text-slate-500 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatDateTime(b.expiryTimestamp)}
                        </span>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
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
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => void inspectBatchOnChain(b.batchId)}
                        >
                          Inspect
                        </Button>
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

function MetricBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <span className="text-[11px] font-medium text-slate-500">{label}</span>
      <p className="mt-1 font-mono text-sm font-bold text-slate-900 tabular-nums">
        {value}
      </p>
    </div>
  );
}
