import {
  Address,
  Contract,
  nativeToScVal,
  rpc as StellarRpc,
  scValToNative,
  Transaction,
  TransactionBuilder,
  xdr,
} from "@stellar/stellar-sdk";
import type { ComputedRecipient } from "@/lib/allocation/engine";
import { formatStroops } from "@/lib/allocation/money";
import {
  getTokenSacAddress,
  STELLAR_CONFIG,
  type SupportedAssetCode,
} from "./config";

export type OnChainEscrowLifecycle =
  | "funded"
  | "released"
  | "partially_claimed"
  | "completed"
  | "expired"
  | "refunded";

export interface OnChainRecipientStatus {
  recipient: string;
  amountStroops: bigint;
  amountFormatted: string;
  claimed: boolean;
}

export interface OnChainEscrowBatch {
  batchId: number;
  contractId: string;
  owner: string;
  token: string;
  label: string;
  totalFundedStroops: bigint;
  totalFundedFormatted: string;
  totalClaimedStroops: bigint;
  totalClaimedFormatted: string;
  totalRefundedStroops: bigint;
  totalRefundedFormatted: string;
  remainingStroops: bigint;
  remainingFormatted: string;
  recipientCount: number;
  claimedCount: number;
  expiryTimestamp: number;
  createdAt: number;
  released: boolean;
  refunded: boolean;
  lifecycle: OnChainEscrowLifecycle;
  recipients: OnChainRecipientStatus[];
}

export interface SorobanSubmissionResult {
  txHash: string;
  confirmed: boolean;
  successful: boolean;
  ledger?: number;
  returnValue?: unknown;
  error?: string;
}

export function createSorobanRpcServer(): StellarRpc.Server {
  return new StellarRpc.Server(STELLAR_CONFIG.rpcUrl);
}

function getEscrowContractIdOrThrow(contractIdOverride?: string): string {
  const id = (contractIdOverride || STELLAR_CONFIG.escrowContractId).trim();
  if (!id) {
    throw new Error(
      "Escrow contract ID is not configured (NEXT_PUBLIC_ESCROW_CONTRACT_ID)."
    );
  }
  return id;
}

async function buildPreparedContractCall(params: {
  callerAddress: string;
  contractId?: string;
  method: string;
  args: xdr.ScVal[];
}): Promise<string> {
  const server = createSorobanRpcServer();
  const contractId = getEscrowContractIdOrThrow(params.contractId);
  const account = await server.getAccount(params.callerAddress);
  const contract = new Contract(contractId);

  const tx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
  })
    .addOperation(contract.call(params.method, ...params.args))
    .setTimeout(180)
    .build();

  const prepared = await server.prepareTransaction(tx);
  return prepared.toXDR();
}

export async function buildCreateEscrowBatchTx(params: {
  ownerAddress: string;
  asset: SupportedAssetCode;
  recipients: ComputedRecipient[];
  expiryTimestamp: number;
  label: string;
  contractId?: string;
}): Promise<string> {
  const tokenSac = getTokenSacAddress(params.asset);
  const recipientScVals = params.recipients.map((r) =>
    new Address(r.address).toScVal()
  );
  const amountScVals = params.recipients.map((r) =>
    nativeToScVal(r.amountStroops, { type: "i128" })
  );

  return buildPreparedContractCall({
    callerAddress: params.ownerAddress,
    contractId: params.contractId,
    method: "create_batch",
    args: [
      new Address(params.ownerAddress).toScVal(),
      new Address(tokenSac).toScVal(),
      xdr.ScVal.scvVec(recipientScVals),
      xdr.ScVal.scvVec(amountScVals),
      nativeToScVal(params.expiryTimestamp, { type: "u64" }),
      nativeToScVal(params.label.slice(0, 64), { type: "string" }),
    ],
  });
}

export async function buildReleaseBatchTx(params: {
  ownerAddress: string;
  batchId: number;
  contractId?: string;
}): Promise<string> {
  return buildPreparedContractCall({
    callerAddress: params.ownerAddress,
    contractId: params.contractId,
    method: "release_batch",
    args: [nativeToScVal(params.batchId, { type: "u64" })],
  });
}

export async function buildClaimBatchTx(params: {
  recipientAddress: string;
  batchId: number;
  contractId?: string;
}): Promise<string> {
  return buildPreparedContractCall({
    callerAddress: params.recipientAddress,
    contractId: params.contractId,
    method: "claim",
    args: [
      nativeToScVal(params.batchId, { type: "u64" }),
      new Address(params.recipientAddress).toScVal(),
    ],
  });
}

export async function buildRefundBatchTx(params: {
  ownerAddress: string;
  batchId: number;
  contractId?: string;
}): Promise<string> {
  return buildPreparedContractCall({
    callerAddress: params.ownerAddress,
    contractId: params.contractId,
    method: "refund_unclaimed",
    args: [nativeToScVal(params.batchId, { type: "u64" })],
  });
}

export async function submitAndConfirmSorobanTx(
  signedTxXdr: string
): Promise<SorobanSubmissionResult> {
  const server = createSorobanRpcServer();
  const tx = TransactionBuilder.fromXDR(
    signedTxXdr,
    STELLAR_CONFIG.networkPassphrase
  ) as Transaction;

  const sendResponse = await server.sendTransaction(tx);
  if (sendResponse.status === "ERROR") {
    return {
      txHash: sendResponse.hash,
      confirmed: false,
      successful: false,
      error: `Soroban RPC rejected transaction (${sendResponse.errorResult?.toXDR("base64") || "ERROR"}).`,
    };
  }

  const finalResult = await server.pollTransaction(sendResponse.hash, {
    attempts: 25,
    sleepStrategy: StellarRpc.BasicSleepStrategy,
  });

  if (finalResult.status === StellarRpc.Api.GetTransactionStatus.SUCCESS) {
    let returnValue: unknown = undefined;
    if (finalResult.returnValue) {
      try {
        returnValue = scValToNative(finalResult.returnValue);
      } catch {
        returnValue = undefined;
      }
    }
    return {
      txHash: sendResponse.hash,
      confirmed: true,
      successful: true,
      ledger: finalResult.ledger,
      returnValue,
    };
  }

  return {
    txHash: sendResponse.hash,
    confirmed: finalResult.status === StellarRpc.Api.GetTransactionStatus.FAILED,
    successful: false,
    ledger:
      "ledger" in finalResult
        ? (finalResult as { ledger?: number }).ledger
        : undefined,
    error:
      finalResult.status === StellarRpc.Api.GetTransactionStatus.NOT_FOUND
        ? "Transaction confirmation timed out on Soroban RPC."
        : "Soroban transaction failed on-chain.",
  };
}

/**
 * Simulates read-only contract calls (`get_batch` and `get_recipient_statuses`)
 * without needing a user signature.
 */
export async function fetchOnChainEscrowBatch(
  batchId: number,
  options?: { contractId?: string; readerAddress?: string }
): Promise<OnChainEscrowBatch> {
  const server = createSorobanRpcServer();
  const contractId = getEscrowContractIdOrThrow(options?.contractId);
  const contract = new Contract(contractId);

  // Use a well-known funded Testnet account (USDC issuer) as read-only simulation source if no wallet is connected.
  const simAddress = options?.readerAddress || STELLAR_CONFIG.usdcIssuer;
  const account = await server.getAccount(simAddress);

  const batchTx = new TransactionBuilder(account, {
    fee: "100",
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
  })
    .addOperation(
      contract.call("get_batch", nativeToScVal(batchId, { type: "u64" }))
    )
    .setTimeout(30)
    .build();

  const batchSim = await server.simulateTransaction(batchTx);
  if (StellarRpc.Api.isSimulationError(batchSim) || !batchSim.result) {
    throw new Error(
      StellarRpc.Api.isSimulationError(batchSim)
        ? batchSim.error
        : `Batch #${batchId} not found on escrow contract.`
    );
  }

  const rawBatch = scValToNative(batchSim.result.retval) as {
    id: bigint | number;
    owner: string;
    token: string;
    label: string;
    total_funded: bigint;
    total_claimed: bigint;
    total_refunded: bigint;
    recipient_count: number;
    claimed_count: number;
    expiry_timestamp: bigint | number;
    created_at: bigint | number;
    released: boolean;
    refunded: boolean;
  };

  // Fetch per-recipient claim statuses
  const statusTx = new TransactionBuilder(account, {
    fee: "100",
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
  })
    .addOperation(
      contract.call(
        "get_recipient_statuses",
        nativeToScVal(batchId, { type: "u64" })
      )
    )
    .setTimeout(30)
    .build();

  const statusSim = await server.simulateTransaction(statusTx);
  let recipients: OnChainRecipientStatus[] = [];
  if (!StellarRpc.Api.isSimulationError(statusSim) && statusSim.result) {
    const rawList = scValToNative(statusSim.result.retval) as Array<{
      recipient: string;
      amount: bigint;
      claimed: boolean;
    }>;
    recipients = rawList.map((item) => {
      const amt = BigInt(item.amount);
      return {
        recipient: item.recipient,
        amountStroops: amt,
        amountFormatted: formatStroops(amt),
        claimed: Boolean(item.claimed),
      };
    });
  }

  const totalFunded = BigInt(rawBatch.total_funded);
  const totalClaimed = BigInt(rawBatch.total_claimed);
  const totalRefunded = BigInt(rawBatch.total_refunded);
  const remaining = totalFunded - totalClaimed - totalRefunded;
  const expiryTs = Number(rawBatch.expiry_timestamp);
  const nowSec = Math.floor(Date.now() / 1000);

  let lifecycle: OnChainEscrowLifecycle = "funded";
  if (rawBatch.refunded) {
    lifecycle = "refunded";
  } else if (remaining === 0n && totalClaimed === totalFunded) {
    lifecycle = "completed";
  } else if (nowSec > expiryTs && remaining > 0n) {
    lifecycle = "expired";
  } else if (rawBatch.released && totalClaimed > 0n) {
    lifecycle = "partially_claimed";
  } else if (rawBatch.released) {
    lifecycle = "released";
  }

  return {
    batchId: Number(rawBatch.id),
    contractId,
    owner: rawBatch.owner,
    token: rawBatch.token,
    label: rawBatch.label,
    totalFundedStroops: totalFunded,
    totalFundedFormatted: formatStroops(totalFunded),
    totalClaimedStroops: totalClaimed,
    totalClaimedFormatted: formatStroops(totalClaimed),
    totalRefundedStroops: totalRefunded,
    totalRefundedFormatted: formatStroops(totalRefunded),
    remainingStroops: remaining,
    remainingFormatted: formatStroops(remaining),
    recipientCount: Number(rawBatch.recipient_count),
    claimedCount: Number(rawBatch.claimed_count),
    expiryTimestamp: expiryTs,
    createdAt: Number(rawBatch.created_at),
    released: Boolean(rawBatch.released),
    refunded: Boolean(rawBatch.refunded),
    lifecycle,
    recipients,
  };
}
