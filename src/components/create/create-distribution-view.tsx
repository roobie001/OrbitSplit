"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookUser,
  CheckCircle2,
  Coins,
  ExternalLink,
  Info,
  Loader2,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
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
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import type { AiDistributionResponse } from "@/lib/ai/schema";
import {
  calculateAllocationPlan,
  type AllocationMethod,
  type PaymentMode,
  type RecipientInput,
} from "@/lib/allocation/engine";
import type { SavedRecipientRecord } from "@/lib/db/types";
import {
  getExplorerTxUrl,
  getTokenSacAddress,
  STELLAR_CONFIG,
  type SupportedAssetCode,
} from "@/lib/stellar/config";
import {
  buildDirectPaymentTransactions,
  preflightDirectPayment,
  submitAndConfirmDirectPayment,
} from "@/lib/stellar/direct-payment";
import {
  buildCreateEscrowBatchTx,
  submitAndConfirmSorobanTx,
} from "@/lib/stellar/escrow-client";
import { signWithVarial } from "@/lib/stellar/wallet";
import { shortenAddress } from "@/lib/utils";

const AI_EXAMPLE_PROMPT =
  "Distribute 5,000 USDC among five contributors. Allocate 30% to the project lead, 25% to the designer, 20% to the backend developer, 15% to the frontend developer and 10% to the tester.";

function createEmptyRecipient(idx: number): RecipientInput {
  return {
    id: `rec-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    name: "",
    address: "",
    amount: "",
    percentage: "",
  };
}

export function CreateDistributionView() {
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "manual" ? "manual" : "ai";

  const {
    connected,
    address,
    balances,
    networkMismatch,
    connect,
    refreshBalances,
  } = useWallet();

  const [creationTab, setCreationTab] = useState<"ai" | "manual">(initialMode);

  // Distribution configuration state
  const [title, setTitle] = useState("Contributor Sprint Payout");
  const [asset, setAsset] = useState<SupportedAssetCode>("USDC");
  const [allocationMethod, setAllocationMethod] =
    useState<AllocationMethod>("percentage");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("direct");
  const [totalAmount, setTotalAmount] = useState("5000");
  const [escrowDays, setEscrowDays] = useState("7");
  const [recipients, setRecipients] = useState<RecipientInput[]>([
    {
      id: "rec-1",
      name: "Project Lead",
      address: "",
      percentage: "30",
      amount: "",
    },
    {
      id: "rec-2",
      name: "Designer",
      address: "",
      percentage: "25",
      amount: "",
    },
    {
      id: "rec-3",
      name: "Backend Developer",
      address: "",
      percentage: "20",
      amount: "",
    },
    {
      id: "rec-4",
      name: "Frontend Developer",
      address: "",
      percentage: "15",
      amount: "",
    },
    {
      id: "rec-5",
      name: "Tester",
      address: "",
      percentage: "10",
      amount: "",
    },
  ]);

  // Saved address book
  const [savedRecipients, setSavedRecipients] = useState<SavedRecipientRecord[]>(
    []
  );
  const [addressBookOpen, setAddressBookOpen] = useState<string | null>(null);

  // AI assistant state
  const [aiPrompt, setAiPrompt] = useState(AI_EXAMPLE_PROMPT);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiParsed, setAiParsed] = useState<AiDistributionResponse | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  // Review & execution state
  const [reviewOpen, setReviewOpen] = useState(false);
  const [explicitApproved, setExplicitApproved] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [execStage, setExecStage] = useState<string>("");
  const [execError, setExecError] = useState<string | null>(null);
  const [preflightWarnings, setPreflightWarnings] = useState<string[]>([]);
  const [execSuccess, setExecSuccess] = useState<{
    mode: PaymentMode;
    txHashes: string[];
    escrowBatchId?: number;
    distributionId: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/ai/parse-distribution", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { configured?: boolean }) =>
        setAiConfigured(Boolean(d.configured))
      )
      .catch(() => setAiConfigured(false));
  }, []);

  useEffect(() => {
    let active = true;
    const qs = address ? `?wallet=${encodeURIComponent(address)}` : "";
    fetch(`/api/recipients${qs}`, { cache: "no-store" })
      .then(async (res) => {
        if (!active || !res.ok) return;
        const data = (await res.json()) as {
          recipients: SavedRecipientRecord[];
        };
        if (active) setSavedRecipients(data.recipients || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [address]);

  const availableBalance = useMemo(() => {
    if (!connected || !balances) return null;
    return asset === "USDC" ? balances.usdcBalance : balances.xlmBalance;
  }, [asset, balances, connected]);

  const plan = useMemo(
    () =>
      calculateAllocationPlan({
        asset,
        allocationMethod,
        paymentMode,
        totalAmount,
        recipients,
        senderAddress: address,
        availableBalance,
      }),
    [
      address,
      allocationMethod,
      asset,
      availableBalance,
      paymentMode,
      recipients,
      totalAmount,
    ]
  );

  const handleAiParse = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiParsed(null);
    try {
      const res = await fetch("/api/ai/parse-distribution", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instruction: aiPrompt,
          savedRecipients: savedRecipients.map((r) => ({
            name: r.name,
            address: r.walletAddress,
          })),
        }),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        parsed?: AiDistributionResponse;
        error?: string;
        details?: string[];
      };

      if (!res.ok) {
        if (data.configured === false) {
          setAiConfigured(false);
        }
        throw new Error(
          data.error ||
            data.details?.join(" ") ||
            "AI failed to parse instruction."
        );
      }

      if (data.parsed) {
        setAiParsed(data.parsed);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI parsing error.");
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiResultToBuilder = () => {
    if (!aiParsed) return;
    if (aiParsed.title) setTitle(aiParsed.title);
    setAsset(aiParsed.asset);
    setAllocationMethod(aiParsed.allocationMethod);
    if (aiParsed.paymentModeSuggestion) {
      setPaymentMode(aiParsed.paymentModeSuggestion);
    }
    if (aiParsed.totalAmount) {
      setTotalAmount(String(aiParsed.totalAmount));
    } else if (aiParsed.allocationMethod === "percentage") {
      setTotalAmount("");
    }
    setRecipients(
      aiParsed.recipients.map((r, idx) => ({
        id: `ai-${Date.now()}-${idx}`,
        name: r.name,
        address: r.address || "",
        amount: r.amount !== undefined ? String(r.amount) : "",
        percentage: r.percentage !== undefined ? String(r.percentage) : "",
      }))
    );
    setCreationTab("manual");
  };

  const updateRecipient = (id: string, patch: Partial<RecipientInput>) => {
    setRecipients((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  };

  const addRecipient = () => {
    setRecipients((prev) => [...prev, createEmptyRecipient(prev.length + 1)]);
  };

  const removeRecipient = (id: string) => {
    setRecipients((prev) =>
      prev.length > 1 ? prev.filter((r) => r.id !== id) : prev
    );
  };

  const openReview = () => {
    setExplicitApproved(false);
    setExecError(null);
    setPreflightWarnings([]);
    setExecSuccess(null);
    setReviewOpen(true);
  };

  const handleExecuteDistribution = async () => {
    if (!connected || !address) {
      setExecError("Connect your Varial wallet before approving.");
      return;
    }
    if (networkMismatch) {
      setExecError("Switch Varial to Stellar Testnet before signing.");
      return;
    }
    if (!plan.valid || !explicitApproved) return;

    setExecuting(true);
    setExecError(null);
    setPreflightWarnings([]);

    const idempotencyKey = `dist-${crypto.randomUUID()}`;
    let distributionId = "";

    try {
      setExecStage("Saving distribution draft...");
      const createRes = await fetch("/api/distributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey,
          ownerWallet: address,
          title: title.trim() || "OrbitSplit Distribution",
          assetCode: asset,
          allocationMethod,
          paymentMode,
          totalAmount: plan.totalFormatted,
          totalStroops: plan.totalStroops.toString(),
          aiPrompt: aiPrompt.trim() || null,
          status: "awaiting_approval",
          recipients: plan.recipients.map((r) => ({
            recipientName: r.name,
            recipientAddress: r.address,
            amount: r.amountFormatted,
            amountStroops: r.amountStroops.toString(),
            percentage: r.percentageFormatted,
          })),
        }),
      });

      const createData = (await createRes.json()) as {
        distribution?: { id: string };
        error?: string;
      };
      if (!createRes.ok || !createData.distribution) {
        throw new Error(createData.error || "Failed to save distribution.");
      }
      distributionId = createData.distribution.id;

      if (paymentMode === "direct") {
        setExecStage("Validating destination accounts & trustlines on Horizon...");
        const preflight = await preflightDirectPayment(
          address,
          asset,
          plan.recipients
        );
        if (!preflight.ready) {
          setPreflightWarnings(preflight.errors);
          await fetch(`/api/distributions/${distributionId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: "failed",
              errorMessage: preflight.errors.join(" "),
            }),
          });
          throw new Error(preflight.errors[0] || "Horizon preflight failed.");
        }

        setExecStage("Building Stellar payment transaction...");
        const groups = await buildDirectPaymentTransactions({
          senderAddress: address,
          asset,
          recipients: plan.recipients,
          memoText: title.slice(0, 28) || "OrbitSplit",
        });

        await fetch(`/api/distributions/${distributionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "submitted" }),
        });

        const confirmedHashes: string[] = [];
        for (const group of groups) {
          setExecStage(
            `Requesting Varial wallet signature (group ${group.groupIndex + 1}/${group.totalGroups})...`
          );
          const { signedTxXdr } = await signWithVarial(group.xdr, address);

          setExecStage("Submitting & confirming on Stellar Testnet...");
          const submission = await submitAndConfirmDirectPayment(
            signedTxXdr,
            group.groupIndex
          );

          await fetch("/api/transactions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              idempotencyKey: `${idempotencyKey}-g${group.groupIndex}`,
              distributionId,
              distributionTitle: title.trim() || "OrbitSplit Distribution",
              ownerWallet: address,
              txHash: submission.txHash,
              txType: "direct_payment",
              assetCode: asset,
              totalAmount: group.totalFormatted,
              recipientCount: group.operationCount,
              status: submission.confirmed
                ? "confirmed"
                : submission.error
                ? "failed"
                : "submitted",
              ledger: submission.ledger ?? null,
              feeCharged: submission.feeCharged ?? null,
              verifiedAt: submission.confirmed ? new Date().toISOString() : null,
            }),
          });

          if (!submission.confirmed || !submission.successful) {
            throw new Error(
              submission.error || "Transaction was not confirmed on Horizon."
            );
          }

          confirmedHashes.push(submission.txHash);
        }

        await fetch(`/api/distributions/${distributionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "confirmed",
            txHash: confirmedHashes[0],
          }),
        });

        await refreshBalances();
        setExecSuccess({
          mode: "direct",
          txHashes: confirmedHashes,
          distributionId,
        });
      } else {
        // Escrow Distribution
        if (!STELLAR_CONFIG.escrowContractId) {
          throw new Error(
            "Escrow contract ID is not configured (NEXT_PUBLIC_ESCROW_CONTRACT_ID)."
          );
        }

        const daysNum = Math.max(1, Number(escrowDays) || 7);
        const expiryTimestamp =
          Math.floor(Date.now() / 1000) + Math.round(daysNum * 86400);

        setExecStage("Simulating & preparing Soroban escrow transaction...");
        const preparedXdr = await buildCreateEscrowBatchTx({
          ownerAddress: address,
          asset,
          recipients: plan.recipients,
          expiryTimestamp,
          label: title.trim() || "OrbitSplit Escrow",
        });

        await fetch(`/api/distributions/${distributionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "submitted" }),
        });

        setExecStage("Requesting Varial authorization for Soroban escrow...");
        const { signedTxXdr } = await signWithVarial(preparedXdr, address);

        setExecStage("Submitting & confirming Soroban escrow batch...");
        const submission = await submitAndConfirmSorobanTx(signedTxXdr);

        await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idempotencyKey: `${idempotencyKey}-escrow`,
            distributionId,
            distributionTitle: title.trim() || "OrbitSplit Escrow",
            ownerWallet: address,
            txHash: submission.txHash,
            txType: "escrow_create",
            assetCode: asset,
            totalAmount: plan.totalFormatted,
            recipientCount: plan.recipients.length,
            status: submission.confirmed && submission.successful
              ? "confirmed"
              : "failed",
            ledger: submission.ledger ?? null,
            verifiedAt:
              submission.confirmed && submission.successful
                ? new Date().toISOString()
                : null,
          }),
        });

        if (!submission.confirmed || !submission.successful) {
          throw new Error(
            submission.error || "Escrow transaction failed on Soroban."
          );
        }

        const batchId = Number(submission.returnValue);
        if (!Number.isFinite(batchId) || batchId <= 0) {
          throw new Error(
            "Escrow confirmed on-chain, but batch ID could not be decoded from return value."
          );
        }

        await fetch("/api/escrow", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            distributionId,
            contractId: STELLAR_CONFIG.escrowContractId,
            batchId,
            ownerWallet: address,
            tokenAddress: getTokenSacAddress(asset),
            assetCode: asset,
            label: title.trim() || "OrbitSplit Escrow",
            totalFundedStroops: plan.totalStroops.toString(),
            claimedStroops: "0",
            refundedStroops: "0",
            status: "funded",
            expiryTimestamp: new Date(expiryTimestamp * 1000).toISOString(),
            createTxHash: submission.txHash,
          }),
        });

        await fetch(`/api/distributions/${distributionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "funded",
            txHash: submission.txHash,
            escrowBatchId: batchId,
          }),
        });

        await refreshBalances();
        setExecSuccess({
          mode: "escrow",
          txHashes: [submission.txHash],
          escrowBatchId: batchId,
          distributionId,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Distribution execution failed.";
      setExecError(msg);
      if (distributionId) {
        await fetch(`/api/distributions/${distributionId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "failed", errorMessage: msg }),
        }).catch(() => {});
      }
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Create Distribution
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Parse natural-language instructions with AI or configure recipients
            manually. Every amount is recalculated deterministically in stroops.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/80 p-1">
          <button
            type="button"
            onClick={() => setCreationTab("ai")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all cursor-pointer ${
              creationTab === "ai"
                ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI-Assisted
          </button>
          <button
            type="button"
            onClick={() => setCreationTab("manual")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all cursor-pointer ${
              creationTab === "manual"
                ? "bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            Manual Builder
          </button>
        </div>
      </div>

      {/* AI-Assisted Panel */}
      {creationTab === "ai" && (
        <Card className="border-cyan-500/25">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-cyan-400" />
                  AI Allocation Parser
                </CardTitle>
                <CardDescription>
                  Describe your payout in plain English. AI extracts recipients,
                  percentages, and assets—it never invents addresses or signs
                  transactions.
                </CardDescription>
              </div>
              {aiConfigured === false && (
                <Badge variant="warning">
                  AI_API_KEY not set — Manual mode active
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. Distribute 5,000 USDC among five contributors: 30% to project lead..."
              rows={4}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  onClick={() => void handleAiParse()}
                  disabled={aiLoading || aiPrompt.trim().length < 5}
                >
                  {aiLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Parsing Instruction...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Parse with AI
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAiPrompt(AI_EXAMPLE_PROMPT)}
                >
                  Load Example Prompt
                </Button>
              </div>

              <button
                type="button"
                onClick={() => setCreationTab("manual")}
                className="text-xs text-cyan-400 hover:text-cyan-300 underline cursor-pointer"
              >
                Skip to Manual Builder →
              </button>
            </div>

            {aiError && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium">{aiError}</p>
                  <p className="mt-1 text-amber-300/80">
                    You can always configure or edit the exact split in the
                    Manual Builder below without AI credentials.
                  </p>
                </div>
              </div>
            )}

            {aiParsed && (
              <div className="rounded-2xl border border-cyan-500/30 bg-slate-900/80 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-white">
                      {aiParsed.title}
                    </h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {aiParsed.explanation || "Structured allocation extracted."}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="cyan">{aiParsed.asset}</Badge>
                    <Badge variant="default">{aiParsed.allocationMethod}</Badge>
                    {aiParsed.totalAmount && (
                      <Badge variant="success">
                        Total: {aiParsed.totalAmount}
                      </Badge>
                    )}
                  </div>
                </div>

                {aiParsed.conflicts.length > 0 && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                      Conflicts Detected
                    </div>
                    {aiParsed.conflicts.map((c, idx) => (
                      <p key={idx}>• {c}</p>
                    ))}
                  </div>
                )}

                {aiParsed.missingInfo.length > 0 && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <Info className="h-3.5 w-3.5 text-amber-400" />
                      Missing Information Needed Before Signing
                    </div>
                    {aiParsed.missingInfo.map((m, idx) => (
                      <p key={idx}>• {m}</p>
                    ))}
                  </div>
                )}

                {aiParsed.clarificationQuestions.length > 0 && (
                  <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-200 space-y-1">
                    <div className="font-semibold">Clarification Questions</div>
                    {aiParsed.clarificationQuestions.map((q, idx) => (
                      <p key={idx}>• {q}</p>
                    ))}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button type="button" onClick={applyAiResultToBuilder}>
                    Apply to Allocation Builder
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Main Builder + Live Deterministic Allocation Summary */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {/* Configuration Card */}
          <Card>
            <CardHeader>
              <CardTitle>1. Distribution Settings</CardTitle>
              <CardDescription>
                Choose asset, allocation method, and payment execution mode
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Distribution Name
                  </label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Q4 Engineering Grants"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Asset (Stellar Testnet)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["USDC", "XLM"] as SupportedAssetCode[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setAsset(code)}
                        className={`h-10 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                          asset === code
                            ? "border-cyan-400 bg-cyan-500/15 text-cyan-200"
                            : "border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white"
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Allocation Method
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAllocationMethod("percentage")}
                      className={`h-10 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                        allocationMethod === "percentage"
                          ? "border-blue-400 bg-blue-500/20 text-white"
                          : "border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white"
                      }`}
                    >
                      Percentage (%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllocationMethod("fixed")}
                      className={`h-10 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                        allocationMethod === "fixed"
                          ? "border-blue-400 bg-blue-500/20 text-white"
                          : "border-slate-700 bg-slate-900/70 text-slate-400 hover:text-white"
                      }`}
                    >
                      Fixed Amount
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    {allocationMethod === "percentage"
                      ? `Total Amount (${asset})`
                      : `Computed Total (${asset})`}
                  </label>
                  {allocationMethod === "percentage" ? (
                    <Input
                      value={totalAmount}
                      onChange={(e) => setTotalAmount(e.target.value)}
                      placeholder="5000"
                      inputMode="decimal"
                    />
                  ) : (
                    <div className="flex h-10 items-center rounded-lg border border-slate-800 bg-slate-900/70 px-3 text-sm font-mono tabular-nums text-cyan-300">
                      {plan.totalFormatted} {asset}
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Mode Selection */}
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Payment Mode
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMode("direct")}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      paymentMode === "direct"
                        ? "border-cyan-400/70 bg-cyan-500/10"
                        : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-sm font-semibold text-white">
                        <Send className="h-4 w-4 text-cyan-400" />
                        Direct Distribution
                      </span>
                      <Badge variant="cyan">Instant</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">
                      Single wallet-signed Stellar transaction with up to 100
                      atomic payment operations.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMode("escrow")}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      paymentMode === "escrow"
                        ? "border-blue-400/70 bg-blue-500/10"
                        : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-sm font-semibold text-white">
                        <Lock className="h-4 w-4 text-blue-400" />
                        Escrow Distribution
                      </span>
                      <Badge variant="default">Soroban</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-400">
                      Lock funds in Soroban contract, release when ready, allow
                      claims & expiry refunds.
                    </p>
                  </button>
                </div>
              </div>

              {paymentMode === "escrow" && (
                <div className="rounded-xl border border-blue-500/20 bg-blue-950/20 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">
                      Escrow Claim Expiry Window (Days)
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Unclaimed funds become refundable to the owner after
                      expiry.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {["1", "7", "30"].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setEscrowDays(d)}
                        className={`rounded-lg border px-2.5 py-1 text-xs cursor-pointer ${
                          escrowDays === d
                            ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                            : "border-slate-700 text-slate-400"
                        }`}
                      >
                        {d}d
                      </button>
                    ))}
                    <Input
                      value={escrowDays}
                      onChange={(e) => setEscrowDays(e.target.value)}
                      className="w-20 h-8 text-xs"
                      inputMode="numeric"
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recipients Editor Card */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>
                  2. Recipients ({recipients.length})
                </CardTitle>
                <CardDescription>
                  Enter valid Stellar Testnet public keys (G...) and amounts or
                  percentages
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={addRecipient}
              >
                <Plus className="h-3.5 w-3.5" />
                Add Recipient
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {recipients.map((rec, idx) => {
                const computed = plan.recipients[idx];
                const recErrors = plan.errors.filter(
                  (e) => e.recipientId === rec.id
                );

                return (
                  <div
                    key={rec.id}
                    className={`rounded-xl border p-3.5 space-y-3 ${
                      recErrors.length > 0
                        ? "border-rose-500/40 bg-rose-950/10"
                        : "border-slate-800 bg-slate-900/40"
                    }`}
                  >
                    <div className="grid gap-3 sm:grid-cols-12 items-start">
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] text-slate-400">
                          Name / Role
                        </label>
                        <Input
                          value={rec.name}
                          onChange={(e) =>
                            updateRecipient(rec.id, { name: e.target.value })
                          }
                          placeholder={`Recipient #${idx + 1}`}
                        />
                      </div>

                      <div className="sm:col-span-6">
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] text-slate-400">
                            Stellar Wallet Address (G...)
                          </label>
                          {savedRecipients.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setAddressBookOpen(
                                  addressBookOpen === rec.id ? null : rec.id
                                )
                              }
                              className="inline-flex items-center gap-1 text-[11px] text-cyan-400 hover:text-cyan-300 cursor-pointer"
                            >
                              <BookUser className="h-3 w-3" />
                              Pick Saved
                            </button>
                          )}
                        </div>
                        <Input
                          value={rec.address}
                          onChange={(e) =>
                            updateRecipient(rec.id, { address: e.target.value })
                          }
                          placeholder="G..."
                          className="font-mono text-xs"
                        />
                        {addressBookOpen === rec.id && (
                          <div className="mt-1.5 rounded-lg border border-slate-700 bg-slate-950 p-1.5 space-y-1 max-h-36 overflow-y-auto">
                            {savedRecipients.map((saved) => (
                              <button
                                key={saved.id}
                                type="button"
                                onClick={() => {
                                  updateRecipient(rec.id, {
                                    name: rec.name || saved.name,
                                    address: saved.walletAddress,
                                  });
                                  setAddressBookOpen(null);
                                }}
                                className="w-full flex items-center justify-between rounded-md px-2 py-1 text-left text-xs hover:bg-slate-800 cursor-pointer"
                              >
                                <span className="text-slate-200">
                                  {saved.name}
                                </span>
                                <span className="font-mono text-slate-400">
                                  {shortenAddress(saved.walletAddress, 5)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] text-slate-400">
                          {allocationMethod === "percentage"
                            ? "Share (%)"
                            : `Amount (${asset})`}
                        </label>
                        {allocationMethod === "percentage" ? (
                          <Input
                            value={rec.percentage ?? ""}
                            onChange={(e) =>
                              updateRecipient(rec.id, {
                                percentage: e.target.value,
                              })
                            }
                            placeholder="25"
                            inputMode="decimal"
                          />
                        ) : (
                          <Input
                            value={rec.amount ?? ""}
                            onChange={(e) =>
                              updateRecipient(rec.id, {
                                amount: e.target.value,
                              })
                            }
                            placeholder="1000"
                            inputMode="decimal"
                          />
                        )}
                      </div>

                      <div className="sm:col-span-1 flex sm:justify-end pt-5">
                        <button
                          type="button"
                          onClick={() => removeRecipient(rec.id)}
                          disabled={recipients.length <= 1}
                          className="rounded-lg p-2 text-slate-500 hover:bg-slate-800 hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                          title="Remove recipient"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-800/70">
                      <span className="text-slate-400">
                        Deterministic Payout:{" "}
                        <strong className="font-mono tabular-nums text-cyan-300">
                          {computed ? `${computed.amountFormatted} ${asset}` : "—"}
                        </strong>{" "}
                        <span className="text-slate-500">
                          ({computed ? `${computed.percentageFormatted}%` : "0%"})
                        </span>
                      </span>
                      {recErrors.length > 0 && (
                        <span className="text-rose-300">
                          {recErrors[0].message}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Sticky Deterministic Summary Sidebar */}
        <div className="space-y-4">
          <Card className="sticky top-22 border-blue-500/25">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-cyan-400" />
                Deterministic Allocation Check
              </CardTitle>
              <CardDescription>
                Exact 7-decimal Stellar stroop calculation
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
                <SummaryRow
                  label="Total Allocation"
                  value={`${plan.totalFormatted} ${asset}`}
                  highlight
                />
                <SummaryRow
                  label="Allocation Sum"
                  value={`${plan.totalPercentageFormatted}%`}
                />
                <SummaryRow
                  label="Recipients"
                  value={`${recipients.length}`}
                />
                <SummaryRow
                  label="Payment Mode"
                  value={
                    paymentMode === "direct"
                      ? "Direct Bulk Payment"
                      : "Soroban Escrow"
                  }
                />
                <SummaryRow
                  label="Network"
                  value="Stellar Testnet"
                />
                <SummaryRow
                  label="Est. Network Fee"
                  value={`~${plan.estimatedFeeXlm} XLM`}
                />
                {connected && availableBalance !== null && (
                  <SummaryRow
                    label={`Your ${asset} Balance`}
                    value={`${Number(availableBalance).toFixed(4)} ${asset}`}
                  />
                )}
              </div>

              {plan.errors.length > 0 && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 space-y-1.5 text-rose-200">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                    Validation Issues ({plan.errors.length})
                  </div>
                  <ul className="space-y-1 text-[11px] max-h-40 overflow-y-auto">
                    {plan.errors.map((err, i) => (
                      <li key={i}>• {err.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {plan.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-1.5 text-amber-200">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                    Warnings
                  </div>
                  <ul className="space-y-1 text-[11px]">
                    {plan.warnings.map((w, i) => (
                      <li key={i}>• {w.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {!connected ? (
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => void connect()}
                >
                  <Wallet className="h-4 w-4" />
                  Connect Varial to Review & Sign
                </Button>
              ) : (
                <Button
                  type="button"
                  className="w-full"
                  disabled={!plan.valid || networkMismatch}
                  onClick={openReview}
                >
                  Review & Approve Distribution
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Distribution Review & Execution Dialog */}
      <Dialog
        open={reviewOpen}
        onOpenChange={(open) => {
          if (!executing) setReviewOpen(open);
        }}
        title="Review & Approve Distribution"
        description="Verify every recipient address, exact stroop amount, and Stellar Testnet fee before signing in Varial."
      >
        {execSuccess ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center space-y-2">
              <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto" />
              <h3 className="text-lg font-semibold text-white">
                {execSuccess.mode === "direct"
                  ? "Direct Distribution Confirmed on Stellar Testnet"
                  : `Escrow Batch #${execSuccess.escrowBatchId} Funded on Soroban`}
              </h3>
              <p className="text-xs text-slate-300">
                Ledger confirmation has been verified on-chain.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-slate-400">
                Verified Transaction Hash(es)
              </p>
              {execSuccess.txHashes.map((h) => (
                <a
                  key={h}
                  href={getExplorerTxUrl(h)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2.5 text-xs font-mono text-cyan-300 hover:border-cyan-500/40"
                >
                  <span className="truncate mr-2">{h}</span>
                  <ExternalLink className="h-4 w-4 shrink-0" />
                </a>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              {execSuccess.mode === "escrow" && execSuccess.escrowBatchId && (
                <Link href={`/escrow?batchId=${execSuccess.escrowBatchId}`}>
                  <Button>
                    Manage Escrow Batch #{execSuccess.escrowBatchId}
                  </Button>
                </Link>
              )}
              <Link href="/history">
                <Button variant="secondary">View Transaction History</Button>
              </Link>
              <Button variant="outline" onClick={() => setReviewOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <span className="text-slate-400">Total Amount</span>
                <p className="mt-1 font-mono text-sm font-bold text-cyan-300">
                  {plan.totalFormatted} {asset}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <span className="text-slate-400">Recipients</span>
                <p className="mt-1 text-sm font-bold text-white">
                  {plan.recipients.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <span className="text-slate-400">Mode & Network</span>
                <p className="mt-1 text-sm font-bold text-white capitalize">
                  {paymentMode} • Testnet
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 overflow-hidden">
              <div className="max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="px-3 py-2 font-medium">Recipient</th>
                      <th className="px-3 py-2 font-medium">Address</th>
                      <th className="px-3 py-2 font-medium text-right">%</th>
                      <th className="px-3 py-2 font-medium text-right">
                        Amount ({asset})
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {plan.recipients.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-medium text-slate-200">
                          {r.name}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-400">
                          {shortenAddress(r.address, 6)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-300">
                          {r.percentageFormatted}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-cyan-300">
                          {r.amountFormatted}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-2.5 text-xs">
              <span className="text-slate-400 flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5 text-cyan-400" />
                Estimated Stellar Network Fee
              </span>
              <span className="font-mono text-slate-200">
                ~{plan.estimatedFeeXlm} XLM
              </span>
            </div>

            {plan.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
                {plan.warnings.map((w, i) => (
                  <p key={i}>• {w.message}</p>
                ))}
              </div>
            )}

            {preflightWarnings.length > 0 && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200 space-y-1">
                <p className="font-semibold">Horizon Preflight Failed:</p>
                {preflightWarnings.map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}

            {execError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {execError}
              </div>
            )}

            {executing && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3.5 flex items-center gap-3 text-xs text-cyan-200">
                <Loader2 className="h-4 w-4 animate-spin text-cyan-400 shrink-0" />
                <span>{execStage}</span>
              </div>
            )}

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/40 p-3 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={explicitApproved}
                onChange={(e) => setExplicitApproved(e.target.checked)}
                disabled={executing}
                className="mt-0.5 rounded border-slate-600 accent-cyan-500"
              />
              <span>
                I have reviewed all recipient Stellar addresses, individual
                allocations, and network fees, and explicitly approve requesting
                a signature from my Varial wallet.
              </span>
            </label>

            <div className="flex justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                disabled={executing}
                onClick={() => setReviewOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!explicitApproved || executing || !plan.valid}
                onClick={() => void handleExecuteDistribution()}
              >
                {executing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Processing...
                  </>
                ) : paymentMode === "direct" ? (
                  "Sign & Execute Direct Payout"
                ) : (
                  "Sign & Fund Escrow Batch"
                )}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-slate-400">{label}</span>
      <span
        className={
          highlight
            ? "font-mono font-bold text-cyan-300 tabular-nums"
            : "font-medium text-slate-200 tabular-nums"
        }
      >
        {value}
      </span>
    </div>
  );
}
