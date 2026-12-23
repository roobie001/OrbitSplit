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
  ClipboardPaste,
  Clock,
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

const EXPIRY_PRESETS = [
  { label: "5 min (Test)", seconds: 300 },
  { label: "1 hour", seconds: 3600 },
  { label: "1 day", seconds: 86400 },
  { label: "7 days", seconds: 604800 },
  { label: "30 days", seconds: 2592000 },
];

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
    authenticated,
    address,
    balances,
    networkMismatch,
    connect,
    authenticate,
    refreshBalances,
  } = useWallet();

  const [creationTab, setCreationTab] = useState<"ai" | "manual">(initialMode);

  // Distribution configuration state
  const [title, setTitle] = useState("Team Sprint Payout");
  const [asset, setAsset] = useState<SupportedAssetCode>("XLM");
  const [allocationMethod, setAllocationMethod] =
    useState<AllocationMethod>("percentage");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("direct");
  const [totalAmount, setTotalAmount] = useState("100");
  const [escrowSeconds, setEscrowSeconds] = useState<number>(604800);
  const [recipients, setRecipients] = useState<RecipientInput[]>([
    {
      id: "rec-1",
      name: "Recipient 1",
      address: "",
      percentage: "60",
      amount: "",
    },
    {
      id: "rec-2",
      name: "Recipient 2",
      address: "",
      percentage: "40",
      amount: "",
    },
  ]);

  // Progressive validation state (avoid red banners on untouched form)
  const [hasInteracted, setHasInteracted] = useState(false);

  // Saved address book & Bulk Paste dialog
  const [savedRecipients, setSavedRecipients] = useState<SavedRecipientRecord[]>(
    []
  );
  const [addressBookOpen, setAddressBookOpen] = useState<string | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkError, setBulkError] = useState<string | null>(null);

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
    const load = async () => {
      if (!authenticated || !address) {
        if (active) setSavedRecipients([]);
        return;
      }
      try {
        const res = await fetch(
          `/api/recipients?wallet=${encodeURIComponent(address)}`,
          { cache: "no-store" }
        );
        if (!active) return;
        if (!res.ok) {
          setSavedRecipients([]);
          return;
        }
        const data = (await res.json()) as {
          recipients: SavedRecipientRecord[];
        };
        if (active) setSavedRecipients(data.recipients || []);
      } catch {
        // non-fatal
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [address, authenticated]);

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

  const missingAddressesCount = useMemo(
    () => recipients.filter((r) => !r.address.trim()).length,
    [recipients]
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

  const loadSampleFiveWaySplit = () => {
    setTitle("Contributor Sprint Payout");
    setAsset("USDC");
    setAllocationMethod("percentage");
    setTotalAmount("5000");
    setRecipients([
      { id: "sample-1", name: "Project Lead", address: "", percentage: "30", amount: "" },
      { id: "sample-2", name: "Designer", address: "", percentage: "25", amount: "" },
      { id: "sample-3", name: "Backend Developer", address: "", percentage: "20", amount: "" },
      { id: "sample-4", name: "Frontend Developer", address: "", percentage: "15", amount: "" },
      { id: "sample-5", name: "Tester", address: "", percentage: "10", amount: "" },
    ]);
    setCreationTab("manual");
    setHasInteracted(false);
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
    setHasInteracted(false);
  };

  const updateRecipient = (id: string, patch: Partial<RecipientInput>) => {
    setHasInteracted(true);
    setRecipients((prev) =>
      prev.map((r) => (r.id === id ? { ...r, ...patch } : r))
    );
  };

  const addRecipient = () => {
    setHasInteracted(true);
    setRecipients((prev) => [...prev, createEmptyRecipient(prev.length + 1)]);
  };

  const removeRecipient = (id: string) => {
    setHasInteracted(true);
    setRecipients((prev) =>
      prev.length > 1 ? prev.filter((r) => r.id !== id) : prev
    );
  };

  const handleBulkImport = () => {
    setBulkError(null);
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      setBulkError("Paste at least one line (e.g. Alice, G..., 50).");
      return;
    }

    const imported: RecipientInput[] = [];
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split(/[,\t;]+/).map((p) => p.trim());
      let name = `Recipient ${i + 1}`;
      let addr = "";
      let val = "";

      if (parts.length === 1) {
        addr = parts[0];
      } else if (parts.length === 2) {
        if (parts[0].startsWith("G") && parts[0].length >= 50) {
          addr = parts[0];
          val = parts[1].replace(/%$/, "");
        } else {
          name = parts[0];
          addr = parts[1];
        }
      } else {
        name = parts[0] || name;
        addr = parts[1] || "";
        val = (parts[2] || "").replace(/%$/, "");
      }

      imported.push({
        id: `bulk-${Date.now()}-${i}`,
        name,
        address: addr,
        percentage: allocationMethod === "percentage" ? val : "",
        amount: allocationMethod === "fixed" ? val : "",
      });
    }

    setRecipients(imported);
    setHasInteracted(true);
    setBulkText("");
    setBulkModalOpen(false);
  };

  const openReview = () => {
    setHasInteracted(true);
    if (!plan.valid) return;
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
      if (!authenticated) {
        setExecStage("Verifying wallet ownership session...");
        const verified = await authenticate();
        if (!verified) {
          throw new Error(
            "Wallet session verification is required before creating and recording a distribution."
          );
        }
      }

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
        if (!STELLAR_CONFIG.escrowContractId) {
          throw new Error(
            "Escrow contract ID is not configured (NEXT_PUBLIC_ESCROW_CONTRACT_ID)."
          );
        }

        const expiryTimestamp =
          Math.floor(Date.now() / 1000) + Math.max(60, escrowSeconds);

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
      {/* Header + Mode Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Create Distribution
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Describe your payout with AI or configure recipients manually. Every
            amount is recalculated to 7-decimal precision before you sign.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setCreationTab("ai")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              creationTab === "ai"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
            AI-Assisted
          </button>
          <button
            type="button"
            onClick={() => setCreationTab("manual")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              creationTab === "manual"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Send className="h-3.5 w-3.5 text-blue-600" />
            Manual Builder
          </button>
        </div>
      </div>

      {/* AI-Assisted Panel */}
      {creationTab === "ai" && (
        <Card className="border-indigo-200/80 bg-gradient-to-br from-white via-white to-indigo-50/40">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  AI Allocation Assistant
                </CardTitle>
                <CardDescription>
                  Describe recipients, percentages, or fixed amounts in plain
                  English. AI prepares a draft—you verify addresses and sign.
                </CardDescription>
              </div>
              {aiConfigured === false && (
                <Badge variant="warning">
                  Server AI Key Not Set — Use Sample or Manual
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="e.g. Distribute 5,000 USDC among five contributors: 30% to project lead..."
              rows={3}
            />

            {aiConfigured === false && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <code className="font-mono font-semibold">AI_API_KEY</code> is
                  not configured in <code className="font-mono">.env.local</code>
                  . You can still load the 5-contributor sample split or use the
                  Manual Builder directly.
                </span>
                <button
                  type="button"
                  onClick={loadSampleFiveWaySplit}
                  className="font-semibold text-amber-950 underline hover:no-underline cursor-pointer"
                >
                  Apply 5-way sample to builder →
                </button>
              </div>
            )}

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
                  Reset Example Prompt
                </Button>
              </div>

              <button
                type="button"
                onClick={() => setCreationTab("manual")}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Switch to Manual Builder →
              </button>
            </div>

            {aiError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{aiError}</p>
                  <p className="mt-1 text-amber-800">
                    Use <strong>Apply 5-way sample</strong> above or configure
                    recipients directly in the Manual Builder below.
                  </p>
                </div>
              </div>
            )}

            {aiParsed && (
              <div className="rounded-2xl border border-indigo-200 bg-white p-4 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      {aiParsed.title}
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {aiParsed.explanation || "Structured allocation extracted."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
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
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
                      Conflicts Detected
                    </div>
                    {aiParsed.conflicts.map((c, idx) => (
                      <p key={idx}>• {c}</p>
                    ))}
                  </div>
                )}

                {aiParsed.missingInfo.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <Info className="h-3.5 w-3.5 text-amber-600" />
                      Missing Information Needed Before Signing
                    </div>
                    {aiParsed.missingInfo.map((m, idx) => (
                      <p key={idx}>• {m}</p>
                    ))}
                  </div>
                )}

                {aiParsed.clarificationQuestions.length > 0 && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900 space-y-1">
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

      {/* Main Builder + Sticky Summary */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 min-w-0 space-y-6">
          {/* 1. Settings */}
          <Card>
            <CardHeader>
              <CardTitle>1. Payout Configuration</CardTitle>
              <CardDescription>
                Pick your token, split method, and whether to pay immediately or
                lock funds in escrow
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Distribution Name
                  </label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Q4 Engineering Grants"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Asset (Stellar Testnet)
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["XLM", "USDC"] as SupportedAssetCode[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setAsset(code)}
                        className={`h-10 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                          asset === code
                            ? "border-blue-600 bg-blue-50 text-blue-700 shadow-2xs"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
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
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Allocation Method
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAllocationMethod("percentage")}
                      className={`h-10 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        allocationMethod === "percentage"
                          ? "border-blue-600 bg-blue-50 text-blue-700 shadow-2xs"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      Percentage (%)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllocationMethod("fixed")}
                      className={`h-10 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                        allocationMethod === "fixed"
                          ? "border-blue-600 bg-blue-50 text-blue-700 shadow-2xs"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      Fixed Amount
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {allocationMethod === "percentage"
                      ? `Total Amount (${asset})`
                      : `Computed Total (${asset})`}
                  </label>
                  {allocationMethod === "percentage" ? (
                    <Input
                      value={totalAmount}
                      onChange={(e) => {
                        setHasInteracted(true);
                        setTotalAmount(e.target.value);
                      }}
                      placeholder="100"
                      inputMode="decimal"
                    />
                  ) : (
                    <div className="flex h-10 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-mono font-semibold tabular-nums text-blue-700">
                      {plan.totalFormatted} {asset}
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Mode Selection */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Payment Mode
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMode("direct")}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      paymentMode === "direct"
                        ? "border-blue-600 bg-blue-50/70 shadow-2xs"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Send className="h-4 w-4 text-blue-600" />
                        Pay Immediately (Direct)
                      </span>
                      <Badge variant="default">Instant</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                      Send up to 100 payouts in one instant Stellar transaction.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMode("escrow")}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      paymentMode === "escrow"
                        ? "border-indigo-600 bg-indigo-50/70 shadow-2xs"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Lock className="h-4 w-4 text-indigo-600" />
                        Hold &amp; Release (Escrow)
                      </span>
                      <Badge variant="indigo">Soroban</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                      Lock funds in Soroban escrow, unlock when ready, and
                      refund unclaimed balances after expiry.
                    </p>
                  </button>
                </div>
              </div>

              {paymentMode === "escrow" && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-indigo-600" />
                        Escrow Claim Window
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Unclaimed funds become refundable to your wallet after
                        this window expires.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {EXPIRY_PRESETS.map((preset) => (
                      <button
                        key={preset.seconds}
                        type="button"
                        onClick={() => setEscrowSeconds(preset.seconds)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          escrowSeconds === preset.seconds
                            ? "border-indigo-600 bg-white text-indigo-700 shadow-2xs"
                            : "border-indigo-200/80 bg-white/60 text-slate-600 hover:bg-white"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Recipients Editor */}
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle>2. Recipients ({recipients.length})</CardTitle>
                <CardDescription>
                  Enter Stellar public keys (G...) or paste a CSV list
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setBulkModalOpen(true)}
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  Paste CSV
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addRecipient}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Recipient
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {recipients.map((rec, idx) => {
                const computed = plan.recipients[idx];
                const recErrors = hasInteracted
                  ? plan.errors.filter((e) => e.recipientId === rec.id)
                  : [];

                return (
                  <div
                    key={rec.id}
                    className={`rounded-xl border p-3.5 sm:p-4 space-y-3 transition-colors ${
                      recErrors.length > 0
                        ? "border-rose-300 bg-rose-50/40"
                        : "border-slate-200 bg-slate-50/60"
                    }`}
                  >
                    {/* Row 1: Name + Amount/Share + Delete */}
                    <div className="grid gap-3 grid-cols-12 items-end">
                      <div className="col-span-12 sm:col-span-6">
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
                          Recipient Name / Role
                        </label>
                        <Input
                          value={rec.name}
                          onChange={(e) =>
                            updateRecipient(rec.id, { name: e.target.value })
                          }
                          placeholder={`Recipient #${idx + 1}`}
                        />
                      </div>

                      <div className="col-span-9 sm:col-span-4">
                        <label className="mb-1 block text-[11px] font-medium text-slate-600">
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
                            placeholder="100"
                            inputMode="decimal"
                          />
                        )}
                      </div>

                      <div className="col-span-3 sm:col-span-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeRecipient(rec.id)}
                          disabled={recipients.length <= 1}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-35 cursor-pointer"
                          title="Remove recipient"
                          aria-label={`Remove ${rec.name || `Recipient ${idx + 1}`}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Row 2: Full-width Stellar Address + Saved Picker */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-medium text-slate-600">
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
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                          >
                            <BookUser className="h-3 w-3" />
                            Pick from Address Book
                          </button>
                        )}
                      </div>
                      <Input
                        value={rec.address}
                        onChange={(e) =>
                          updateRecipient(rec.id, { address: e.target.value })
                        }
                        placeholder="G... (56-character Stellar public key)"
                        className="font-mono text-xs"
                      />
                      {addressBookOpen === rec.id && (
                        <div className="mt-1.5 rounded-xl border border-slate-200 bg-white p-1.5 space-y-1 max-h-40 overflow-y-auto shadow-md">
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
                              className="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 cursor-pointer"
                            >
                              <span className="font-medium text-slate-800">
                                {saved.name}
                              </span>
                              <span className="font-mono text-slate-500">
                                {shortenAddress(saved.walletAddress, 6)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t border-slate-200/70">
                      <span className="text-slate-500">
                        Calculated Payout:{" "}
                        <strong className="font-mono tabular-nums text-blue-700">
                          {computed ? `${computed.amountFormatted} ${asset}` : "—"}
                        </strong>{" "}
                        <span className="text-slate-400">
                          ({computed ? `${computed.percentageFormatted}%` : "0%"})
                        </span>
                      </span>
                      {recErrors.length > 0 && (
                        <span className="font-medium text-rose-600">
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

        {/* Sticky Allocation Summary Sidebar */}
        <div className="min-w-0 space-y-4">
          <Card className="sticky top-22 border-slate-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                Distribution Summary
              </CardTitle>
              <CardDescription>
                Exact 7-decimal Stellar calculation
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                <SummaryRow
                  label="Total Payout"
                  value={`${plan.totalFormatted} ${asset}`}
                  highlight
                />
                <SummaryRow
                  label="Allocation Sum"
                  value={`${plan.totalPercentageFormatted}%`}
                />
                <SummaryRow label="Recipients" value={`${recipients.length}`} />
                <SummaryRow
                  label="Mode"
                  value={
                    paymentMode === "direct"
                      ? "Direct (Instant)"
                      : "Soroban Escrow"
                  }
                />
                <SummaryRow label="Network" value="Stellar Testnet" />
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

              {!hasInteracted && missingAddressesCount > 0 ? (
                <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3 text-blue-900 flex items-start gap-2">
                  <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <span className="text-[11px] leading-relaxed">
                    Add {missingAddressesCount} Stellar recipient{" "}
                    {missingAddressesCount === 1 ? "address" : "addresses"} to
                    enable review and approval.
                  </span>
                </div>
              ) : (
                plan.errors.length > 0 && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 space-y-1.5 text-rose-800">
                    <div className="font-semibold flex items-center gap-1.5">
                      <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                      Action Required ({plan.errors.length})
                    </div>
                    <ul className="space-y-1 text-[11px] max-h-40 overflow-y-auto">
                      {plan.errors.map((err, i) => (
                        <li key={i}>• {err.message}</li>
                      ))}
                    </ul>
                  </div>
                )
              )}

              {plan.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1.5 text-amber-900">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    Heads Up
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
                  Connect Varial to Review &amp; Sign
                </Button>
              ) : (
                <Button
                  type="button"
                  className="w-full"
                  disabled={!plan.valid || networkMismatch}
                  onClick={openReview}
                >
                  Review &amp; Approve Distribution
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Bulk CSV / Paste Modal */}
      <Dialog
        open={bulkModalOpen}
        onOpenChange={setBulkModalOpen}
        title="Paste Recipients (CSV / Lines)"
        description="Paste one recipient per line: Name, StellarAddress, ShareOrAmount (e.g. Alice, G..., 50)"
      >
        <div className="space-y-4">
          <Textarea
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={"Alice, G..., 60\nBob, G..., 40"}
            rows={6}
            className="font-mono text-xs"
          />
          {bulkError && (
            <p className="text-xs font-medium text-rose-600">{bulkError}</p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleBulkImport}>
              Import Recipients
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Distribution Review & Execution Dialog */}
      <Dialog
        open={reviewOpen}
        onOpenChange={(open) => {
          if (!executing) setReviewOpen(open);
        }}
        title="Review & Approve Distribution"
        description="Verify every recipient address, exact amount, and Stellar Testnet fee before signing in Varial."
      >
        {execSuccess ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center space-y-2">
              <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
              <h3 className="text-lg font-semibold text-slate-900">
                {execSuccess.mode === "direct"
                  ? "Direct Distribution Confirmed on Stellar Testnet"
                  : `Escrow Batch #${execSuccess.escrowBatchId} Funded on Soroban`}
              </h3>
              <p className="text-xs text-slate-600">
                Ledger confirmation has been verified on-chain.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Verified Transaction Hash(es)
              </p>
              {execSuccess.txHashes.map((h) => (
                <a
                  key={h}
                  href={getExplorerTxUrl(h)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-mono text-blue-700 hover:border-blue-300"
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="text-slate-500">Total Amount</span>
                <p className="mt-1 font-mono text-sm font-bold text-blue-700">
                  {plan.totalFormatted} {asset}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="text-slate-500">Recipients</span>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {plan.recipients.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="text-slate-500">Mode &amp; Network</span>
                <p className="mt-1 text-sm font-bold text-slate-900 capitalize">
                  {paymentMode} • Testnet
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <div className="max-h-56 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Recipient</th>
                      <th className="px-3 py-2 font-semibold">Address</th>
                      <th className="px-3 py-2 font-semibold text-right">%</th>
                      <th className="px-3 py-2 font-semibold text-right">
                        Amount ({asset})
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {plan.recipients.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                          {r.name}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-500 whitespace-nowrap">
                          {shortenAddress(r.address, 6)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600 whitespace-nowrap">
                          {r.percentageFormatted}%
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-blue-700 whitespace-nowrap">
                          {r.amountFormatted}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
              <span className="text-slate-600 flex items-center gap-1.5">
                <Coins className="h-3.5 w-3.5 text-blue-600" />
                Estimated Stellar Network Fee
              </span>
              <span className="font-mono font-semibold text-slate-900">
                ~{plan.estimatedFeeXlm} XLM
              </span>
            </div>

            {plan.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                {plan.warnings.map((w, i) => (
                  <p key={i}>• {w.message}</p>
                ))}
              </div>
            )}

            {preflightWarnings.length > 0 && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 space-y-1">
                <p className="font-semibold">Horizon Preflight Failed:</p>
                {preflightWarnings.map((w, i) => (
                  <p key={i}>• {w}</p>
                ))}
              </div>
            )}

            {execError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                {execError}
              </div>
            )}

            {executing && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 flex items-center gap-3 text-xs text-blue-900">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600 shrink-0" />
                <span>{execStage}</span>
              </div>
            )}

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={explicitApproved}
                onChange={(e) => setExplicitApproved(e.target.checked)}
                disabled={executing}
                className="mt-0.5 rounded border-slate-300 accent-blue-600"
              />
              <span>
                I have reviewed all recipient Stellar addresses, individual
                allocations, and network fees, and explicitly approve requesting
                a signature from my Varial wallet.
              </span>
            </label>

            <div className="flex flex-wrap justify-end gap-2.5 pt-1">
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
      <span className="text-slate-500">{label}</span>
      <span
        className={
          highlight
            ? "font-mono font-bold text-blue-700 tabular-nums"
            : "font-semibold text-slate-800 tabular-nums"
        }
      >
        {value}
      </span>
    </div>
  );
}
