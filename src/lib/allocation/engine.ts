import { StrKey } from "@stellar/stellar-sdk";
import { STELLAR_CONFIG, type SupportedAssetCode } from "@/lib/stellar/config";
import {
  allocateByPercentagePpm,
  formatPpmAsPercent,
  formatStroops,
  parseDecimalToStroops,
  parsePercentageToPpm,
  PERCENT_SCALE_PPM,
} from "./money";

export type AllocationMethod = "fixed" | "percentage";
export type PaymentMode = "direct" | "escrow";

export interface RecipientInput {
  id: string;
  name: string;
  address: string;
  /** Used when allocationMethod === "fixed" */
  amount?: string;
  /** Used when allocationMethod === "percentage" */
  percentage?: string;
}

export interface ComputedRecipient {
  id: string;
  name: string;
  address: string;
  amountStroops: bigint;
  amountFormatted: string;
  percentagePpm: bigint;
  percentageFormatted: string;
}

export interface AllocationValidationIssue {
  code: string;
  field?: string;
  recipientId?: string;
  message: string;
}

export interface AllocationPlanResult {
  valid: boolean;
  asset: SupportedAssetCode;
  allocationMethod: AllocationMethod;
  paymentMode: PaymentMode;
  totalStroops: bigint;
  totalFormatted: string;
  totalPercentagePpm: bigint;
  totalPercentageFormatted: string;
  estimatedFeeStroops: bigint;
  estimatedFeeXlm: string;
  transactionGroupsRequired: number;
  recipients: ComputedRecipient[];
  errors: AllocationValidationIssue[];
  warnings: AllocationValidationIssue[];
}

export interface CalculateAllocationParams {
  asset: SupportedAssetCode;
  allocationMethod: AllocationMethod;
  paymentMode: PaymentMode;
  totalAmount?: string;
  recipients: RecipientInput[];
  senderAddress?: string | null;
  availableBalance?: string | null;
  baseFeeStroops?: number;
}

export function isValidStellarPublicKey(address: string): boolean {
  const trimmed = address.trim();
  if (!trimmed) return false;
  return StrKey.isValidEd25519PublicKey(trimmed);
}

/**
 * Deterministic allocation engine.
 * Recalculates every recipient amount in integer stroops (7-decimal precision)
 * and enforces address validity, uniqueness, percentage totals, and balance checks.
 */
export function calculateAllocationPlan(
  params: CalculateAllocationParams
): AllocationPlanResult {
  const {
    asset,
    allocationMethod,
    paymentMode,
    totalAmount = "",
    recipients,
    senderAddress,
    availableBalance,
    baseFeeStroops = 100,
  } = params;

  const errors: AllocationValidationIssue[] = [];
  const warnings: AllocationValidationIssue[] = [];

  if (recipients.length === 0) {
    errors.push({
      code: "NO_RECIPIENTS",
      message: "Add at least one recipient before calculating the distribution.",
    });
  }

  const maxAllowed =
    paymentMode === "escrow"
      ? STELLAR_CONFIG.limits.maxEscrowRecipientsPerBatch
      : STELLAR_CONFIG.limits.maxDirectRecipientsPerTx;

  if (recipients.length > maxAllowed) {
    errors.push({
      code: "BATCH_LIMIT_EXCEEDED",
      message:
        paymentMode === "escrow"
          ? `Soroban escrow batches support up to ${maxAllowed} recipients per batch to stay within contract resource limits (currently ${recipients.length}).`
          : `Single direct Stellar transactions support up to ${maxAllowed} payment operations (currently ${recipients.length}). Split into smaller batches.`,
    });
  }

  // Address validation & duplicate detection
  const seenAddresses = new Map<string, string>();
  const normalizedSender = senderAddress?.trim().toUpperCase() || null;

  for (let i = 0; i < recipients.length; i++) {
    const rec = recipients[i];
    const trimmedName = rec.name.trim();
    const trimmedAddress = rec.address.trim();

    if (!trimmedName) {
      errors.push({
        code: "MISSING_RECIPIENT_NAME",
        recipientId: rec.id,
        field: "name",
        message: `Recipient #${i + 1} is missing a name.`,
      });
    }

    if (!trimmedAddress) {
      errors.push({
        code: "MISSING_ADDRESS",
        recipientId: rec.id,
        field: "address",
        message: `${trimmedName || `Recipient #${i + 1}`} is missing a Stellar wallet address.`,
      });
    } else if (!isValidStellarPublicKey(trimmedAddress)) {
      errors.push({
        code: "INVALID_ADDRESS",
        recipientId: rec.id,
        field: "address",
        message: `${trimmedName || `Recipient #${i + 1}`} has an invalid Stellar public key (${trimmedAddress.slice(0, 8)}...).`,
      });
    } else {
      const canonical = trimmedAddress.toUpperCase();
      const firstId = seenAddresses.get(canonical);
      if (firstId) {
        errors.push({
          code: "DUPLICATE_ADDRESS",
          recipientId: rec.id,
          field: "address",
          message: `Duplicate Stellar address detected for ${trimmedName || `Recipient #${i + 1}`}. Merge duplicate recipients before submitting.`,
        });
      } else {
        seenAddresses.set(canonical, rec.id);
      }

      if (normalizedSender && canonical === normalizedSender) {
        warnings.push({
          code: "SELF_TRANSFER",
          recipientId: rec.id,
          field: "address",
          message: `${trimmedName || `Recipient #${i + 1}`} matches the connected sender address.`,
        });
      }
    }
  }

  let totalStroops = 0n;
  let totalPercentagePpm = 0n;
  const computedRecipients: ComputedRecipient[] = [];

  if (allocationMethod === "fixed") {
    const parsedAmounts: bigint[] = [];

    for (let i = 0; i < recipients.length; i++) {
      const rec = recipients[i];
      try {
        const stroops = parseDecimalToStroops(rec.amount ?? "");
        if (stroops <= 0n) {
          errors.push({
            code: "NON_POSITIVE_AMOUNT",
            recipientId: rec.id,
            field: "amount",
            message: `${rec.name.trim() || `Recipient #${i + 1}`} amount must be greater than 0.`,
          });
          parsedAmounts.push(0n);
        } else {
          parsedAmounts.push(stroops);
          totalStroops += stroops;
        }
      } catch (err) {
        errors.push({
          code: "INVALID_AMOUNT",
          recipientId: rec.id,
          field: "amount",
          message: `${rec.name.trim() || `Recipient #${i + 1}`}: ${(err as Error).message}`,
        });
        parsedAmounts.push(0n);
      }
    }

    // If user also typed a target totalAmount, warn if fixed sum differs
    if (totalAmount.trim()) {
      try {
        const expectedTotal = parseDecimalToStroops(totalAmount);
        if (expectedTotal > 0n && totalStroops > 0n && expectedTotal !== totalStroops) {
          warnings.push({
            code: "TOTAL_MISMATCH",
            field: "totalAmount",
            message: `Sum of fixed amounts (${formatStroops(totalStroops)} ${asset}) differs from target total (${formatStroops(expectedTotal)} ${asset}). Exact fixed sum will be used.`,
          });
        }
      } catch {
        // Ignore invalid target total in fixed mode if fixed sum is computed
      }
    }

    for (let i = 0; i < recipients.length; i++) {
      const rec = recipients[i];
      const stroops = parsedAmounts[i];
      const ppm =
        totalStroops > 0n ? (stroops * PERCENT_SCALE_PPM) / totalStroops : 0n;
      totalPercentagePpm += ppm;

      computedRecipients.push({
        id: rec.id,
        name: rec.name.trim(),
        address: rec.address.trim(),
        amountStroops: stroops,
        amountFormatted: formatStroops(stroops, { trimTrailingZeros: true, minDecimals: 2 }),
        percentagePpm: ppm,
        percentageFormatted: formatPpmAsPercent(ppm),
      });
    }
  } else {
    // Percentage mode
    let targetTotalStroops = 0n;
    try {
      targetTotalStroops = parseDecimalToStroops(totalAmount);
      if (targetTotalStroops <= 0n) {
        errors.push({
          code: "NON_POSITIVE_TOTAL",
          field: "totalAmount",
          message: "Total distribution amount must be greater than 0.",
        });
      }
    } catch (err) {
      errors.push({
        code: "INVALID_TOTAL_AMOUNT",
        field: "totalAmount",
        message: (err as Error).message,
      });
    }

    const ppmList: bigint[] = [];
    for (let i = 0; i < recipients.length; i++) {
      const rec = recipients[i];
      try {
        const ppm = parsePercentageToPpm(rec.percentage ?? "");
        if (ppm <= 0n) {
          errors.push({
            code: "NON_POSITIVE_PERCENTAGE",
            recipientId: rec.id,
            field: "percentage",
            message: `${rec.name.trim() || `Recipient #${i + 1}`} percentage must be greater than 0%.`,
          });
        }
        ppmList.push(ppm);
        totalPercentagePpm += ppm;
      } catch (err) {
        errors.push({
          code: "INVALID_PERCENTAGE",
          recipientId: rec.id,
          field: "percentage",
          message: `${rec.name.trim() || `Recipient #${i + 1}`}: ${(err as Error).message}`,
        });
        ppmList.push(0n);
      }
    }

    if (recipients.length > 0 && totalPercentagePpm !== PERCENT_SCALE_PPM) {
      errors.push({
        code: "PERCENTAGE_TOTAL_INVALID",
        field: "percentage",
        message: `Percentages must sum to exactly 100% (currently ${formatPpmAsPercent(totalPercentagePpm)}%).`,
      });
    }

    let allocatedStroops: bigint[] = recipients.map(() => 0n);
    if (
      targetTotalStroops > 0n &&
      recipients.length > 0 &&
      totalPercentagePpm === PERCENT_SCALE_PPM
    ) {
      allocatedStroops = allocateByPercentagePpm(targetTotalStroops, ppmList);
      totalStroops = targetTotalStroops;

      for (let i = 0; i < recipients.length; i++) {
        if (allocatedStroops[i] <= 0n) {
          errors.push({
            code: "DUST_ALLOCATION",
            recipientId: recipients[i].id,
            message: `${recipients[i].name.trim() || `Recipient #${i + 1}`} resolves to 0 stroops. Increase total amount or percentage.`,
          });
        }
      }
    } else {
      totalStroops = targetTotalStroops;
    }

    for (let i = 0; i < recipients.length; i++) {
      const rec = recipients[i];
      const stroops = allocatedStroops[i];
      const ppm = ppmList[i];
      computedRecipients.push({
        id: rec.id,
        name: rec.name.trim(),
        address: rec.address.trim(),
        amountStroops: stroops,
        amountFormatted: formatStroops(stroops, { trimTrailingZeros: true, minDecimals: 2 }),
        percentagePpm: ppm,
        percentageFormatted: formatPpmAsPercent(ppm),
      });
    }
  }

  // Balance validation if sender balance is provided
  if (availableBalance !== null && availableBalance !== undefined && availableBalance !== "") {
    try {
      const balanceStroops = parseDecimalToStroops(availableBalance);
      if (totalStroops > 0n && balanceStroops < totalStroops) {
        errors.push({
          code: "INSUFFICIENT_BALANCE",
          field: "totalAmount",
          message: `Insufficient ${asset} balance. Required ${formatStroops(totalStroops)} ${asset}, available ${formatStroops(balanceStroops)} ${asset}.`,
        });
      }
    } catch {
      // Ignore malformed external balance string
    }
  }

  // Fee calculation
  const opCount = Math.max(1, recipients.length);
  const estimatedFeeStroops =
    paymentMode === "direct"
      ? BigInt(baseFeeStroops) * BigInt(opCount)
      : 500_000n; // Typical Soroban inclusion + resource fee buffer (~0.05 XLM)

  if (paymentMode === "escrow" && !STELLAR_CONFIG.escrowContractId) {
    warnings.push({
      code: "ESCROW_CONTRACT_NOT_CONFIGURED",
      message:
        "NEXT_PUBLIC_ESCROW_CONTRACT_ID is not configured yet. Deploy the Soroban escrow contract or switch to Direct Distribution.",
    });
  }

  return {
    valid: errors.length === 0 && totalStroops > 0n,
    asset,
    allocationMethod,
    paymentMode,
    totalStroops,
    totalFormatted: formatStroops(totalStroops, { trimTrailingZeros: true, minDecimals: 2 }),
    totalPercentagePpm,
    totalPercentageFormatted: formatPpmAsPercent(totalPercentagePpm),
    estimatedFeeStroops,
    estimatedFeeXlm: formatStroops(estimatedFeeStroops, {
      trimTrailingZeros: true,
      minDecimals: 4,
    }),
    transactionGroupsRequired:
      paymentMode === "direct"
        ? Math.max(
            1,
            Math.ceil(recipients.length / STELLAR_CONFIG.limits.maxDirectRecipientsPerTx)
          )
        : 1,
    recipients: computedRecipients,
    errors,
    warnings,
  };
}
