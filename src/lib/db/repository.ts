import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { formatStroops } from "@/lib/allocation/money";
import { OwnershipError } from "@/lib/auth/session";
import type {
  DashboardSnapshot,
  DistributionRecipientRecord,
  DistributionRecord,
  DistributionStatus,
  EscrowBatchRecord,
  SavedRecipientRecord,
  TransactionRecord,
  TransactionStatus,
  TransactionType,
} from "./types";

interface LocalStoreData {
  recipients: SavedRecipientRecord[];
  distributions: DistributionRecord[];
  transactions: TransactionRecord[];
  escrowBatches: EscrowBatchRecord[];
}

function getLocalStorePath(): string {
  return (
    process.env.ORBITSPLIT_LOCAL_DB_PATH?.trim() ||
    path.join(process.cwd(), ".orbitsplit-local-db.json")
  );
}

function assertOwnerWallet(ownerWallet?: string | null): string {
  const clean = ownerWallet?.trim();
  if (!clean) {
    throw new OwnershipError("Authenticated owner wallet is required.", 401);
  }
  return clean;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function readLocalStore(): Promise<LocalStoreData> {
  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ getLocalStorePath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    return {
      recipients: parsed.recipients || [],
      distributions: parsed.distributions || [],
      transactions: parsed.transactions || [],
      escrowBatches: parsed.escrowBatches || [],
    };
  } catch {
    return {
      recipients: [],
      distributions: [],
      transactions: [],
      escrowBatches: [],
    };
  }
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  await fs.writeFile(
    /*turbopackIgnore: true*/ getLocalStorePath(),
    JSON.stringify(data, null, 2),
    "utf8"
  );
}

function mapSupabaseDistribution(row: Record<string, unknown>): DistributionRecord {
  const rawRecs = Array.isArray(row.distribution_recipients)
    ? (row.distribution_recipients as Record<string, unknown>[])
    : [];

  return {
    id: String(row.id),
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
    ownerWallet: String(row.owner_wallet),
    title: String(row.title),
    assetCode: (row.asset_code as "USDC" | "XLM") || "USDC",
    assetIssuer: row.asset_issuer ? String(row.asset_issuer) : null,
    allocationMethod: (row.allocation_method as "fixed" | "percentage") || "fixed",
    paymentMode: (row.payment_mode as "direct" | "escrow") || "direct",
    totalAmount: String(row.total_amount),
    totalStroops: String(row.total_stroops),
    recipientCount: Number(row.recipient_count),
    aiPrompt: row.ai_prompt ? String(row.ai_prompt) : null,
    status: row.status as DistributionStatus,
    network: "testnet",
    txHash: row.tx_hash ? String(row.tx_hash) : null,
    escrowBatchId:
      row.escrow_batch_id !== null && row.escrow_batch_id !== undefined
        ? Number(row.escrow_batch_id)
        : null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    recipients: rawRecs.map((r) => ({
      id: String(r.id),
      distributionId: String(r.distribution_id),
      ownerWallet: String(r.owner_wallet),
      recipientName: String(r.recipient_name),
      recipientAddress: String(r.recipient_address),
      amount: String(r.amount),
      amountStroops: String(r.amount_stroops),
      percentage: String(r.percentage),
      claimed: Boolean(r.claimed),
      claimedAt: r.claimed_at ? String(r.claimed_at) : null,
      claimTxHash: r.claim_tx_hash ? String(r.claim_tx_hash) : null,
    })),
  };
}

function mapSupabaseTx(row: Record<string, unknown>): TransactionRecord {
  return {
    id: String(row.id),
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
    distributionId: row.distribution_id ? String(row.distribution_id) : null,
    distributionTitle: row.distribution_title
      ? String(row.distribution_title)
      : null,
    ownerWallet: String(row.owner_wallet),
    txHash: String(row.tx_hash),
    txType: row.tx_type as TransactionType,
    assetCode: (row.asset_code as "USDC" | "XLM") || "USDC",
    totalAmount: String(row.total_amount),
    recipientCount: Number(row.recipient_count),
    status: row.status as TransactionStatus,
    ledger:
      row.ledger !== null && row.ledger !== undefined ? Number(row.ledger) : null,
    feeCharged: row.fee_charged ? String(row.fee_charged) : null,
    network: "testnet",
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    createdAt: String(row.created_at),
  };
}

function mapSupabaseEscrow(row: Record<string, unknown>): EscrowBatchRecord {
  return {
    id: String(row.id),
    distributionId: row.distribution_id ? String(row.distribution_id) : null,
    contractId: String(row.contract_id),
    batchId: Number(row.batch_id),
    ownerWallet: String(row.owner_wallet),
    tokenAddress: String(row.token_address),
    assetCode: (row.asset_code as "USDC" | "XLM") || "USDC",
    label: row.label ? String(row.label) : null,
    totalFundedStroops: String(row.total_funded_stroops),
    claimedStroops: String(row.claimed_stroops ?? "0"),
    refundedStroops: String(row.refunded_stroops ?? "0"),
    status: row.status as DistributionStatus,
    expiryTimestamp: String(row.expiry_timestamp),
    createTxHash: row.create_tx_hash ? String(row.create_tx_hash) : null,
    releaseTxHash: row.release_tx_hash ? String(row.release_tx_hash) : null,
    refundTxHash: row.refund_tx_hash ? String(row.refund_tx_hash) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function listSavedRecipients(
  ownerWallet: string
): Promise<SavedRecipientRecord[]> {
  const owner = assertOwnerWallet(ownerWallet);
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("recipients")
      .select("*")
      .eq("owner_wallet", owner)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data || []).map((r) => ({
      id: String(r.id),
      ownerWallet: String(r.owner_wallet),
      name: String(r.name),
      walletAddress: String(r.wallet_address),
      roleLabel: r.role_label ? String(r.role_label) : null,
      notes: r.notes ? String(r.notes) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    }));
  }

  const store = await readLocalStore();
  return store.recipients.filter((r) => r.ownerWallet === owner);
}

export async function upsertSavedRecipient(input: {
  ownerWallet: string;
  name: string;
  walletAddress: string;
  roleLabel?: string;
  notes?: string;
}): Promise<SavedRecipientRecord> {
  const now = new Date().toISOString();
  const supabase = getSupabaseAdmin();
  if (supabase) {
    await supabase
      .from("profiles")
      .upsert(
        { wallet_address: input.ownerWallet, network: "testnet" },
        { onConflict: "wallet_address" }
      );

    const { data, error } = await supabase
      .from("recipients")
      .upsert(
        {
          owner_wallet: input.ownerWallet,
          name: input.name,
          wallet_address: input.walletAddress,
          role_label: input.roleLabel || null,
          notes: input.notes || null,
        },
        { onConflict: "owner_wallet,wallet_address" }
      )
      .select()
      .single();

    if (error) throw new Error(error.message);
    return {
      id: String(data.id),
      ownerWallet: String(data.owner_wallet),
      name: String(data.name),
      walletAddress: String(data.wallet_address),
      roleLabel: data.role_label ? String(data.role_label) : null,
      notes: data.notes ? String(data.notes) : null,
      createdAt: String(data.created_at),
      updatedAt: String(data.updated_at),
    };
  }

  const store = await readLocalStore();
  const existingIdx = store.recipients.findIndex(
    (r) =>
      r.ownerWallet === input.ownerWallet &&
      r.walletAddress === input.walletAddress
  );
  const record: SavedRecipientRecord = {
    id: existingIdx >= 0 ? store.recipients[existingIdx].id : crypto.randomUUID(),
    ownerWallet: input.ownerWallet,
    name: input.name,
    walletAddress: input.walletAddress,
    roleLabel: input.roleLabel || null,
    notes: input.notes || null,
    createdAt: existingIdx >= 0 ? store.recipients[existingIdx].createdAt : now,
    updatedAt: now,
  };
  if (existingIdx >= 0) {
    store.recipients[existingIdx] = record;
  } else {
    store.recipients.unshift(record);
  }
  await writeLocalStore(store);
  return record;
}

export async function deleteSavedRecipient(
  id: string,
  ownerWallet: string
): Promise<"deleted" | "not_found" | "forbidden"> {
  const owner = assertOwnerWallet(ownerWallet);
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data: existing, error: fetchErr } = await supabase
      .from("recipients")
      .select("id, owner_wallet")
      .eq("id", id)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    if (!existing) return "not_found";
    if (String(existing.owner_wallet) !== owner) return "forbidden";

    const { error } = await supabase
      .from("recipients")
      .delete()
      .eq("id", id)
      .eq("owner_wallet", owner);
    if (error) throw new Error(error.message);
    return "deleted";
  }

  const store = await readLocalStore();
  const existing = store.recipients.find((r) => r.id === id);
  if (!existing) return "not_found";
  if (existing.ownerWallet !== owner) return "forbidden";

  store.recipients = store.recipients.filter(
    (r) => !(r.id === id && r.ownerWallet === owner)
  );
  await writeLocalStore(store);
  return "deleted";
}

export async function createDistributionRecord(input: {
  idempotencyKey?: string;
  ownerWallet: string;
  title: string;
  assetCode: "USDC" | "XLM";
  assetIssuer?: string | null;
  allocationMethod: "fixed" | "percentage";
  paymentMode: "direct" | "escrow";
  totalAmount: string;
  totalStroops: string;
  aiPrompt?: string | null;
  status: DistributionStatus;
  recipients: Array<{
    recipientName: string;
    recipientAddress: string;
    amount: string;
    amountStroops: string;
    percentage: string;
  }>;
}): Promise<DistributionRecord> {
  const now = new Date().toISOString();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    if (input.idempotencyKey) {
      const { data: existing } = await supabase
        .from("distributions")
        .select("*, distribution_recipients(*)")
        .eq("idempotency_key", input.idempotencyKey)
        .maybeSingle();
      if (existing) {
        if (String(existing.owner_wallet) !== input.ownerWallet) {
          throw new OwnershipError(
            "Forbidden: distribution idempotency key belongs to another wallet."
          );
        }
        return mapSupabaseDistribution(existing as Record<string, unknown>);
      }
    }

    await supabase
      .from("profiles")
      .upsert(
        { wallet_address: input.ownerWallet, network: "testnet" },
        { onConflict: "wallet_address" }
      );

    const { data: dist, error: distErr } = await supabase
      .from("distributions")
      .insert({
        idempotency_key: input.idempotencyKey || null,
        owner_wallet: input.ownerWallet,
        title: input.title,
        asset_code: input.assetCode,
        asset_issuer: input.assetIssuer || null,
        allocation_method: input.allocationMethod,
        payment_mode: input.paymentMode,
        total_amount: input.totalAmount,
        total_stroops: input.totalStroops,
        recipient_count: input.recipients.length,
        ai_prompt: input.aiPrompt || null,
        status: input.status,
        network: "testnet",
      })
      .select()
      .single();

    if (distErr) throw new Error(distErr.message);

    const { data: recRows, error: recErr } = await supabase
      .from("distribution_recipients")
      .insert(
        input.recipients.map((r) => ({
          distribution_id: dist.id,
          owner_wallet: input.ownerWallet,
          recipient_name: r.recipientName,
          recipient_address: r.recipientAddress,
          amount: r.amount,
          amount_stroops: r.amountStroops,
          percentage: r.percentage,
        }))
      )
      .select();

    if (recErr) throw new Error(recErr.message);

    return mapSupabaseDistribution({
      ...dist,
      distribution_recipients: recRows || [],
    });
  }

  const store = await readLocalStore();
  if (input.idempotencyKey) {
    const existing = store.distributions.find(
      (d) => d.idempotencyKey === input.idempotencyKey
    );
    if (existing) {
      if (existing.ownerWallet !== input.ownerWallet) {
        throw new OwnershipError(
          "Forbidden: distribution idempotency key belongs to another wallet."
        );
      }
      return existing;
    }
  }

  const distId = crypto.randomUUID();
  const recipients: DistributionRecipientRecord[] = input.recipients.map((r) => ({
    id: crypto.randomUUID(),
    distributionId: distId,
    ownerWallet: input.ownerWallet,
    recipientName: r.recipientName,
    recipientAddress: r.recipientAddress,
    amount: r.amount,
    amountStroops: r.amountStroops,
    percentage: r.percentage,
    claimed: false,
    claimedAt: null,
    claimTxHash: null,
  }));

  const record: DistributionRecord = {
    id: distId,
    idempotencyKey: input.idempotencyKey || null,
    ownerWallet: input.ownerWallet,
    title: input.title,
    assetCode: input.assetCode,
    assetIssuer: input.assetIssuer || null,
    allocationMethod: input.allocationMethod,
    paymentMode: input.paymentMode,
    totalAmount: input.totalAmount,
    totalStroops: input.totalStroops,
    recipientCount: recipients.length,
    aiPrompt: input.aiPrompt || null,
    status: input.status,
    network: "testnet",
    txHash: null,
    escrowBatchId: null,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
    recipients,
  };

  store.distributions.unshift(record);
  await writeLocalStore(store);
  return record;
}

export async function updateDistributionStatus(
  id: string,
  ownerWallet: string,
  patch: {
    status?: DistributionStatus;
    txHash?: string | null;
    escrowBatchId?: number | null;
    errorMessage?: string | null;
  }
): Promise<
  | { status: "ok"; distribution: DistributionRecord }
  | { status: "not_found" }
  | { status: "forbidden" }
> {
  const owner = assertOwnerWallet(ownerWallet);
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data: existing, error: fetchErr } = await supabase
      .from("distributions")
      .select("id, owner_wallet")
      .eq("id", id)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    if (!existing) return { status: "not_found" };
    if (String(existing.owner_wallet) !== owner) {
      return { status: "forbidden" };
    }

    const updatePayload: Record<string, unknown> = {};
    if (patch.status !== undefined) updatePayload.status = patch.status;
    if (patch.txHash !== undefined) updatePayload.tx_hash = patch.txHash;
    if (patch.escrowBatchId !== undefined)
      updatePayload.escrow_batch_id = patch.escrowBatchId;
    if (patch.errorMessage !== undefined)
      updatePayload.error_message = patch.errorMessage;

    const { data, error } = await supabase
      .from("distributions")
      .update(updatePayload)
      .eq("id", id)
      .eq("owner_wallet", owner)
      .select("*, distribution_recipients(*)")
      .maybeSingle();

    if (error) throw new Error(error.message);
    return data
      ? {
          status: "ok",
          distribution: mapSupabaseDistribution(
            data as Record<string, unknown>
          ),
        }
      : { status: "not_found" };
  }

  const store = await readLocalStore();
  const idx = store.distributions.findIndex((d) => d.id === id);
  if (idx === -1) return { status: "not_found" };
  const current = store.distributions[idx];
  if (current.ownerWallet !== owner) return { status: "forbidden" };
  const updated: DistributionRecord = {
    ...current,
    status: patch.status ?? current.status,
    txHash: patch.txHash !== undefined ? patch.txHash : current.txHash,
    escrowBatchId:
      patch.escrowBatchId !== undefined
        ? patch.escrowBatchId
        : current.escrowBatchId,
    errorMessage:
      patch.errorMessage !== undefined
        ? patch.errorMessage
        : current.errorMessage,
    updatedAt: new Date().toISOString(),
  };
  store.distributions[idx] = updated;
  await writeLocalStore(store);
  return { status: "ok", distribution: updated };
}

export async function listDistributions(
  ownerWallet: string
): Promise<DistributionRecord[]> {
  const owner = assertOwnerWallet(ownerWallet);
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("distributions")
      .select("*, distribution_recipients(*)")
      .eq("owner_wallet", owner)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data || []).map((row) =>
      mapSupabaseDistribution(row as Record<string, unknown>)
    );
  }

  const store = await readLocalStore();
  return store.distributions.filter((d) => d.ownerWallet === owner);
}

export async function recordTransaction(input: {
  idempotencyKey?: string;
  distributionId?: string | null;
  distributionTitle?: string | null;
  ownerWallet: string;
  txHash: string;
  txType: TransactionType;
  assetCode: "USDC" | "XLM";
  totalAmount: string;
  recipientCount: number;
  status: TransactionStatus;
  ledger?: number | null;
  feeCharged?: string | null;
  verifiedAt?: string | null;
}): Promise<TransactionRecord> {
  const now = new Date().toISOString();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data: existing } = await supabase
      .from("transactions")
      .select("*")
      .eq("tx_hash", input.txHash)
      .maybeSingle();
    if (existing) {
      if (String(existing.owner_wallet) !== input.ownerWallet) {
        throw new OwnershipError(
          "Forbidden: transaction hash belongs to another wallet."
        );
      }
      const { data: updated, error: updErr } = await supabase
        .from("transactions")
        .update({
          status: input.status,
          ledger: input.ledger ?? existing.ledger,
          fee_charged: input.feeCharged ?? existing.fee_charged,
          verified_at: input.verifiedAt ?? existing.verified_at,
        })
        .eq("id", existing.id)
        .eq("owner_wallet", input.ownerWallet)
        .select()
        .single();
      if (updErr) throw new Error(updErr.message);
      return mapSupabaseTx(updated as Record<string, unknown>);
    }

    const { data, error } = await supabase
      .from("transactions")
      .insert({
        idempotency_key: input.idempotencyKey || null,
        distribution_id: input.distributionId || null,
        owner_wallet: input.ownerWallet,
        tx_hash: input.txHash,
        tx_type: input.txType,
        asset_code: input.assetCode,
        total_amount: input.totalAmount,
        recipient_count: input.recipientCount,
        status: input.status,
        ledger: input.ledger ?? null,
        fee_charged: input.feeCharged ?? null,
        network: "testnet",
        verified_at: input.verifiedAt ?? null,
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return mapSupabaseTx({
      ...data,
      distribution_title: input.distributionTitle || null,
    });
  }

  const store = await readLocalStore();
  const existingIdx = store.transactions.findIndex(
    (t) =>
      t.txHash === input.txHash ||
      (input.idempotencyKey && t.idempotencyKey === input.idempotencyKey)
  );
  if (
    existingIdx >= 0 &&
    store.transactions[existingIdx].ownerWallet !== input.ownerWallet
  ) {
    throw new OwnershipError(
      "Forbidden: transaction record belongs to another wallet."
    );
  }
  const dist =
    input.distributionId &&
    store.distributions.find((d) => d.id === input.distributionId);

  const record: TransactionRecord = {
    id: existingIdx >= 0 ? store.transactions[existingIdx].id : crypto.randomUUID(),
    idempotencyKey: input.idempotencyKey || null,
    distributionId: input.distributionId || null,
    distributionTitle:
      input.distributionTitle || (dist ? dist.title : null) || null,
    ownerWallet: input.ownerWallet,
    txHash: input.txHash,
    txType: input.txType,
    assetCode: input.assetCode,
    totalAmount: input.totalAmount,
    recipientCount: input.recipientCount,
    status: input.status,
    ledger: input.ledger ?? null,
    feeCharged: input.feeCharged ?? null,
    network: "testnet",
    verifiedAt: input.verifiedAt ?? null,
    createdAt: existingIdx >= 0 ? store.transactions[existingIdx].createdAt : now,
  };

  if (existingIdx >= 0) {
    store.transactions[existingIdx] = record;
  } else {
    store.transactions.unshift(record);
  }
  await writeLocalStore(store);
  return record;
}

export async function listTransactions(
  ownerWallet: string
): Promise<TransactionRecord[]> {
  const owner = assertOwnerWallet(ownerWallet);
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("transactions")
      .select("*, distributions(title)")
      .eq("owner_wallet", owner)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data || []).map((row) => {
      const distObj = row.distributions as { title?: string } | null;
      return mapSupabaseTx({
        ...row,
        distribution_title: distObj?.title || null,
      });
    });
  }

  const store = await readLocalStore();
  const list = store.transactions.filter((t) => t.ownerWallet === owner);
  return list.map((t) => {
    if (t.distributionTitle || !t.distributionId) return t;
    const dist = store.distributions.find((d) => d.id === t.distributionId);
    return { ...t, distributionTitle: dist?.title || null };
  });
}

export async function upsertEscrowBatchRecord(input: {
  distributionId?: string | null;
  contractId: string;
  batchId: number;
  ownerWallet: string;
  tokenAddress: string;
  assetCode: "USDC" | "XLM";
  label?: string | null;
  totalFundedStroops: string;
  claimedStroops?: string;
  refundedStroops?: string;
  status: DistributionStatus;
  expiryTimestamp: string;
  createTxHash?: string | null;
  releaseTxHash?: string | null;
  refundTxHash?: string | null;
}): Promise<EscrowBatchRecord> {
  const now = new Date().toISOString();
  const supabase = getSupabaseAdmin();

  if (supabase) {
    const { data: existing } = await supabase
      .from("escrow_batches")
      .select("*")
      .eq("contract_id", input.contractId)
      .eq("batch_id", input.batchId)
      .maybeSingle();

    if (existing && String(existing.owner_wallet) !== input.ownerWallet) {
      throw new OwnershipError(
        "Forbidden: escrow batch record belongs to another wallet."
      );
    }

    const payload = {
      distribution_id: input.distributionId ?? existing?.distribution_id ?? null,
      contract_id: input.contractId,
      batch_id: input.batchId,
      owner_wallet: input.ownerWallet,
      token_address: input.tokenAddress,
      asset_code: input.assetCode,
      label: input.label ?? existing?.label ?? null,
      total_funded_stroops: input.totalFundedStroops,
      claimed_stroops: input.claimedStroops ?? existing?.claimed_stroops ?? "0",
      refunded_stroops: input.refundedStroops ?? existing?.refunded_stroops ?? "0",
      status: input.status,
      expiry_timestamp: input.expiryTimestamp,
      create_tx_hash: input.createTxHash ?? existing?.create_tx_hash ?? null,
      release_tx_hash: input.releaseTxHash ?? existing?.release_tx_hash ?? null,
      refund_tx_hash: input.refundTxHash ?? existing?.refund_tx_hash ?? null,
    };

    const { data, error } = await supabase
      .from("escrow_batches")
      .upsert(payload, { onConflict: "contract_id,batch_id" })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return mapSupabaseEscrow(data as Record<string, unknown>);
  }

  const store = await readLocalStore();
  const idx = store.escrowBatches.findIndex(
    (b) => b.contractId === input.contractId && b.batchId === input.batchId
  );
  const existing = idx >= 0 ? store.escrowBatches[idx] : undefined;
  if (existing && existing.ownerWallet !== input.ownerWallet) {
    throw new OwnershipError(
      "Forbidden: escrow batch record belongs to another wallet."
    );
  }

  const record: EscrowBatchRecord = {
    id: existing?.id || crypto.randomUUID(),
    distributionId: input.distributionId ?? existing?.distributionId ?? null,
    contractId: input.contractId,
    batchId: input.batchId,
    ownerWallet: input.ownerWallet,
    tokenAddress: input.tokenAddress,
    assetCode: input.assetCode,
    label: input.label ?? existing?.label ?? null,
    totalFundedStroops: input.totalFundedStroops,
    claimedStroops: input.claimedStroops ?? existing?.claimedStroops ?? "0",
    refundedStroops: input.refundedStroops ?? existing?.refundedStroops ?? "0",
    status: input.status,
    expiryTimestamp: input.expiryTimestamp,
    createTxHash: input.createTxHash ?? existing?.createTxHash ?? null,
    releaseTxHash: input.releaseTxHash ?? existing?.releaseTxHash ?? null,
    refundTxHash: input.refundTxHash ?? existing?.refundTxHash ?? null,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  if (idx >= 0) {
    store.escrowBatches[idx] = record;
  } else {
    store.escrowBatches.unshift(record);
  }
  await writeLocalStore(store);
  return record;
}

export async function listEscrowBatches(
  ownerWallet: string
): Promise<EscrowBatchRecord[]> {
  const owner = assertOwnerWallet(ownerWallet);
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data, error } = await supabase
      .from("escrow_batches")
      .select("*")
      .eq("owner_wallet", owner)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data || []).map((r) => mapSupabaseEscrow(r as Record<string, unknown>));
  }

  const store = await readLocalStore();
  return store.escrowBatches.filter((b) => b.ownerWallet === owner);
}

export async function getDashboardSnapshot(
  ownerWallet: string
): Promise<DashboardSnapshot> {
  const owner = assertOwnerWallet(ownerWallet);
  const [distributions, transactions, escrowBatches] = await Promise.all([
    listDistributions(owner),
    listTransactions(owner),
    listEscrowBatches(owner),
  ]);

  let distributedUsdcStroops = 0n;
  let distributedXlmStroops = 0n;
  let activeDistributionsCount = 0;

  const activeStatuses = new Set<DistributionStatus>([
    "draft",
    "validated",
    "awaiting_approval",
    "submitted",
    "funded",
    "awaiting_release",
    "released",
    "partially_claimed",
  ]);

  for (const d of distributions) {
    if (activeStatuses.has(d.status)) {
      activeDistributionsCount += 1;
    }
    if (
      d.status === "confirmed" ||
      d.status === "released" ||
      d.status === "partially_claimed" ||
      d.status === "completed" ||
      d.status === "funded"
    ) {
      const amt = BigInt(d.totalStroops || "0");
      if (d.assetCode === "USDC") distributedUsdcStroops += amt;
      else distributedXlmStroops += amt;
    }
  }

  let pendingEscrowStroops = 0n;
  let pendingEscrowCount = 0;
  for (const b of escrowBatches) {
    if (
      b.status === "funded" ||
      b.status === "awaiting_release" ||
      b.status === "released" ||
      b.status === "partially_claimed"
    ) {
      pendingEscrowCount += 1;
      const remaining =
        BigInt(b.totalFundedStroops) -
        BigInt(b.claimedStroops) -
        BigInt(b.refundedStroops);
      if (remaining > 0n) pendingEscrowStroops += remaining;
    }
  }

  return {
    storageMode: isSupabaseConfigured() ? "supabase" : "local-json",
    totalDistributedUsdc: formatStroops(distributedUsdcStroops),
    totalDistributedXlm: formatStroops(distributedXlmStroops),
    distributionCount: distributions.length,
    activeDistributionsCount,
    pendingEscrowUsdc: formatStroops(pendingEscrowStroops),
    pendingEscrowCount,
    recentTransactions: transactions.slice(0, 8),
    distributions,
    escrowBatches,
  };
}
