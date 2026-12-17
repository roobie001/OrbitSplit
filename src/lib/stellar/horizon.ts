import { Horizon } from "@stellar/stellar-sdk";
import { STELLAR_CONFIG, type SupportedAssetCode } from "./config";

export interface AccountBalances {
  address: string;
  exists: boolean;
  xlmBalance: string;
  usdcBalance: string;
  hasUsdcTrustline: boolean;
  subentryCount: number;
}

export interface DestinationCheckResult {
  address: string;
  exists: boolean;
  hasUsdcTrustline: boolean;
  eligibleForAsset: boolean;
  reason?: string;
}

export interface VerifiedTransactionResult {
  found: boolean;
  confirmed: boolean;
  successful: boolean;
  hash: string;
  ledger?: number;
  createdAt?: string;
  feeCharged?: string;
  sourceAccount?: string;
  operationCount?: number;
}

export function createHorizonServer(): Horizon.Server {
  return new Horizon.Server(STELLAR_CONFIG.horizonUrl);
}

export async function fetchAccountBalances(
  address: string
): Promise<AccountBalances> {
  const server = createHorizonServer();
  try {
    const account = await server.loadAccount(address);
    let xlmBalance = "0";
    let usdcBalance = "0";
    let hasUsdcTrustline = false;

    for (const bal of account.balances) {
      if (bal.asset_type === "native") {
        xlmBalance = bal.balance;
      } else if (
        (bal.asset_type === "credit_alphanum4" ||
          bal.asset_type === "credit_alphanum12") &&
        bal.asset_code === "USDC" &&
        bal.asset_issuer === STELLAR_CONFIG.usdcIssuer
      ) {
        hasUsdcTrustline = true;
        usdcBalance = bal.balance;
      }
    }

    return {
      address,
      exists: true,
      xlmBalance,
      usdcBalance,
      hasUsdcTrustline,
      subentryCount: account.subentry_count,
    };
  } catch (err: unknown) {
    const status =
      typeof err === "object" && err !== null && "response" in err
        ? (err as { response?: { status?: number } }).response?.status
        : undefined;
    if (status === 404) {
      return {
        address,
        exists: false,
        xlmBalance: "0",
        usdcBalance: "0",
        hasUsdcTrustline: false,
        subentryCount: 0,
      };
    }
    throw err;
  }
}

export async function validateDestinationAccounts(
  addresses: string[],
  asset: SupportedAssetCode
): Promise<DestinationCheckResult[]> {
  const server = createHorizonServer();

  const checks = await Promise.all(
    addresses.map(async (address): Promise<DestinationCheckResult> => {
      try {
        const account = await server.loadAccount(address);
        const hasUsdcTrustline =
          asset === "XLM"
            ? true
            : account.balances.some(
                (b) =>
                  (b.asset_type === "credit_alphanum4" ||
                    b.asset_type === "credit_alphanum12") &&
                  b.asset_code === "USDC" &&
                  b.asset_issuer === STELLAR_CONFIG.usdcIssuer
              );

        if (asset === "USDC" && !hasUsdcTrustline) {
          return {
            address,
            exists: true,
            hasUsdcTrustline: false,
            eligibleForAsset: false,
            reason: `Account exists on Testnet but has no USDC trustline (${STELLAR_CONFIG.usdcIssuer.slice(0, 8)}...).`,
          };
        }

        return {
          address,
          exists: true,
          hasUsdcTrustline,
          eligibleForAsset: true,
        };
      } catch (err: unknown) {
        const status =
          typeof err === "object" && err !== null && "response" in err
            ? (err as { response?: { status?: number } }).response?.status
            : undefined;
        if (status === 404) {
          return {
            address,
            exists: false,
            hasUsdcTrustline: false,
            eligibleForAsset: false,
            reason:
              "Destination account is not funded/activated on Stellar Testnet.",
          };
        }
        return {
          address,
          exists: false,
          hasUsdcTrustline: false,
          eligibleForAsset: false,
          reason:
            err instanceof Error
              ? err.message
              : "Failed to verify destination account on Horizon.",
        };
      }
    })
  );

  return checks;
}

export async function fetchBaseFeeStroops(): Promise<number> {
  const server = createHorizonServer();
  try {
    const fee = await server.fetchBaseFee();
    return Math.max(fee, 100);
  } catch {
    return 100;
  }
}

export async function verifyTransactionOnHorizon(
  txHash: string
): Promise<VerifiedTransactionResult> {
  const server = createHorizonServer();
  try {
    const tx = await server.transactions().transaction(txHash).call();
    return {
      found: true,
      confirmed: true,
      successful: tx.successful,
      hash: tx.hash,
      ledger: tx.ledger_attr,
      createdAt: tx.created_at,
      feeCharged: tx.fee_charged?.toString(),
      sourceAccount: tx.source_account,
      operationCount: tx.operation_count,
    };
  } catch (err: unknown) {
    const status =
      typeof err === "object" && err !== null && "response" in err
        ? (err as { response?: { status?: number } }).response?.status
        : undefined;
    if (status === 404) {
      return {
        found: false,
        confirmed: false,
        successful: false,
        hash: txHash,
      };
    }
    throw err;
  }
}
