import {
  Memo,
  Operation,
  Transaction,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import type { ComputedRecipient } from "@/lib/allocation/engine";
import { formatStroops, parseDecimalToStroops } from "@/lib/allocation/money";
import {
  getStellarAsset,
  STELLAR_CONFIG,
  type SupportedAssetCode,
} from "./config";
import {
  createHorizonServer,
  fetchAccountBalances,
  fetchBaseFeeStroops,
  validateDestinationAccounts,
  verifyTransactionOnHorizon,
  type DestinationCheckResult,
} from "./horizon";

export interface BuildDirectPaymentOptions {
  senderAddress: string;
  asset: SupportedAssetCode;
  recipients: ComputedRecipient[];
  memoText?: string;
  timeoutSeconds?: number;
}

export interface BuiltDirectPaymentGroup {
  groupIndex: number;
  totalGroups: number;
  xdr: string;
  operationCount: number;
  totalStroops: bigint;
  totalFormatted: string;
  recipients: ComputedRecipient[];
  feeStroops: number;
}

export interface DirectPaymentPreflight {
  ready: boolean;
  senderExists: boolean;
  senderBalanceFormatted: string;
  senderXlmBalance: string;
  destinationChecks: DestinationCheckResult[];
  errors: string[];
}

export interface DirectPaymentSubmissionResult {
  groupIndex: number;
  txHash: string;
  confirmed: boolean;
  successful: boolean;
  ledger?: number;
  feeCharged?: string;
  error?: string;
}

/**
 * Validates sender balance, sender XLM fee reserve, and destination accounts / USDC trustlines
 * against Stellar Testnet Horizon before building payment transactions.
 */
export async function preflightDirectPayment(
  senderAddress: string,
  asset: SupportedAssetCode,
  recipients: ComputedRecipient[]
): Promise<DirectPaymentPreflight> {
  const errors: string[] = [];

  if (recipients.length === 0) {
    errors.push("At least one recipient is required.");
  }

  if (recipients.length > STELLAR_CONFIG.limits.maxDirectRecipientsPerTx) {
    errors.push(
      `MVP direct distributions are capped at ${STELLAR_CONFIG.limits.maxDirectRecipientsPerTx} recipients per transaction.`
    );
  }

  const senderBalances = await fetchAccountBalances(senderAddress);
  if (!senderBalances.exists) {
    errors.push(
      "Sender account does not exist on Stellar Testnet. Fund it via Friendbot first."
    );
  }

  const totalRequiredStroops = recipients.reduce(
    (sum, r) => sum + r.amountStroops,
    0n
  );

  const availableAssetStroops = parseDecimalToStroops(
    asset === "USDC" ? senderBalances.usdcBalance : senderBalances.xlmBalance
  );

  if (asset === "USDC" && !senderBalances.hasUsdcTrustline) {
    errors.push(
      `Sender does not have a Testnet USDC trustline (${STELLAR_CONFIG.usdcIssuer.slice(0, 8)}...).`
    );
  }

  if (availableAssetStroops < totalRequiredStroops) {
    errors.push(
      `Insufficient ${asset} balance: required ${formatStroops(totalRequiredStroops)} ${asset}, available ${formatStroops(availableAssetStroops)} ${asset}.`
    );
  }

  // Check XLM reserve + estimated transaction fees
  const xlmStroops = parseDecimalToStroops(senderBalances.xlmBalance);
  const minReserveStroops = BigInt(2 + senderBalances.subentryCount) * 5_000_000n;
  const estimatedFeeStroops = BigInt(Math.max(1, recipients.length)) * 1000n;
  const minRequiredXlm =
    asset === "XLM"
      ? minReserveStroops + totalRequiredStroops + estimatedFeeStroops
      : minReserveStroops + estimatedFeeStroops;

  if (senderBalances.exists && xlmStroops < minRequiredXlm) {
    errors.push(
      `Insufficient XLM for base reserve and network fees (need at least ${formatStroops(minRequiredXlm)} XLM, have ${senderBalances.xlmBalance} XLM).`
    );
  }

  const destinationChecks = await validateDestinationAccounts(
    recipients.map((r) => r.address),
    asset
  );

  for (const check of destinationChecks) {
    if (!check.eligibleForAsset) {
      errors.push(
        `Recipient ${check.address.slice(0, 8)}...: ${check.reason || "Not eligible for asset."}`
      );
    }
  }

  return {
    ready: errors.length === 0,
    senderExists: senderBalances.exists,
    senderBalanceFormatted:
      asset === "USDC" ? senderBalances.usdcBalance : senderBalances.xlmBalance,
    senderXlmBalance: senderBalances.xlmBalance,
    destinationChecks,
    errors,
  };
}

/**
 * Builds unsigned Stellar payment transaction(s) with one payment operation per recipient,
 * up to 100 operations per transaction.
 */
export async function buildDirectPaymentTransactions(
  options: BuildDirectPaymentOptions
): Promise<BuiltDirectPaymentGroup[]> {
  const {
    senderAddress,
    asset,
    recipients,
    memoText = "OrbitSplit",
    timeoutSeconds = 180,
  } = options;

  if (recipients.length === 0) {
    throw new Error("Cannot build direct payment transaction with 0 recipients.");
  }

  const maxOps = STELLAR_CONFIG.limits.maxDirectRecipientsPerTx;
  const server = createHorizonServer();
  const baseFee = await fetchBaseFeeStroops();
  const stellarAsset = getStellarAsset(asset);

  // Use generous fee multiplier (e.g. 2x baseFee, min 200 stroops per op) to avoid Testnet surge pricing failures
  const feePerOp = Math.max(baseFee * 2, 200);

  const chunks: ComputedRecipient[][] = [];
  for (let i = 0; i < recipients.length; i += maxOps) {
    chunks.push(recipients.slice(i, i + maxOps));
  }

  // Note: If multiple groups are ever needed, sequence numbers must advance sequentially per group.
  const sourceAccount = await server.loadAccount(senderAddress);
  const sanitizedMemo = memoText.replace(/[^\x20-\x7E]/g, "").slice(0, 28);

  const groups: BuiltDirectPaymentGroup[] = [];
  for (let idx = 0; idx < chunks.length; idx++) {
    const chunk = chunks[idx];
    const builder = new TransactionBuilder(sourceAccount, {
      fee: String(feePerOp),
      networkPassphrase: STELLAR_CONFIG.networkPassphrase,
    });

    let groupStroops = 0n;
    for (const rec of chunk) {
      const amountStr = formatStroops(rec.amountStroops, {
        trimTrailingZeros: false,
        minDecimals: 7,
      });
      builder.addOperation(
        Operation.payment({
          destination: rec.address,
          asset: stellarAsset,
          amount: amountStr,
        })
      );
      groupStroops += rec.amountStroops;
    }

    if (sanitizedMemo) {
      builder.addMemo(Memo.text(sanitizedMemo));
    }

    const tx = builder.setTimeout(timeoutSeconds).build();
    groups.push({
      groupIndex: idx,
      totalGroups: chunks.length,
      xdr: tx.toXDR(),
      operationCount: chunk.length,
      totalStroops: groupStroops,
      totalFormatted: formatStroops(groupStroops),
      recipients: chunk,
      feeStroops: feePerOp * chunk.length,
    });
  }

  return groups;
}

/**
 * Submits a signed transaction XDR to Stellar Testnet Horizon and verifies
 * ledger confirmation before returning confirmed=true.
 */
export async function submitAndConfirmDirectPayment(
  signedTxXdr: string,
  groupIndex = 0
): Promise<DirectPaymentSubmissionResult> {
  const server = createHorizonServer();
  const tx = TransactionBuilder.fromXDR(
    signedTxXdr,
    STELLAR_CONFIG.networkPassphrase
  ) as Transaction;

  const expectedHash = tx.hash().toString("hex");

  try {
    const response = await server.submitTransaction(tx);
    const verified = await verifyTransactionOnHorizon(response.hash);

    return {
      groupIndex,
      txHash: response.hash,
      confirmed: verified.confirmed && verified.successful,
      successful: Boolean(response.successful && verified.successful),
      ledger: verified.ledger ?? response.ledger,
      feeCharged: verified.feeCharged,
    };
  } catch (err: unknown) {
    // Check if the transaction actually landed on-chain despite a timeout/gateway hiccup
    try {
      const check = await verifyTransactionOnHorizon(expectedHash);
      if (check.found) {
        return {
          groupIndex,
          txHash: check.hash,
          confirmed: check.confirmed && check.successful,
          successful: check.successful,
          ledger: check.ledger,
          feeCharged: check.feeCharged,
        };
      }
    } catch {
      // Fall through to structured error
    }

    let message = "Failed to submit transaction to Stellar Horizon.";
    if (
      typeof err === "object" &&
      err !== null &&
      "response" in err &&
      (err as { response?: { data?: { extras?: { result_codes?: unknown } } } })
        .response?.data?.extras?.result_codes
    ) {
      const codes = (
        err as { response: { data: { extras: { result_codes: unknown } } } }
      ).response.data.extras.result_codes;
      message = `Stellar transaction rejected (${JSON.stringify(codes)}).`;
    } else if (err instanceof Error) {
      message = err.message;
    }

    return {
      groupIndex,
      txHash: expectedHash,
      confirmed: false,
      successful: false,
      error: message,
    };
  }
}
