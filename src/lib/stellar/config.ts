import { Asset, Networks } from "@stellar/stellar-sdk";

export type SupportedAssetCode = "USDC" | "XLM";

/**
 * Official Stellar Testnet defaults.
 * Verified against Stellar documentation and `stellar contract id asset`:
 * - Classic USDC Issuer (Circle Testnet): GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5
 * - USDC Stellar Asset Contract (SAC): CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA
 */
export const STELLAR_CONFIG = {
  network: (process.env.NEXT_PUBLIC_STELLAR_NETWORK || "testnet") as "testnet",
  networkPassphrase: Networks.TESTNET,
  rpcUrl:
    process.env.NEXT_PUBLIC_STELLAR_RPC_URL || "https://soroban-testnet.stellar.org",
  horizonUrl:
    process.env.NEXT_PUBLIC_STELLAR_HORIZON_URL ||
    "https://horizon-testnet.stellar.org",
  usdcIssuer:
    process.env.NEXT_PUBLIC_USDC_ISSUER ||
    "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  usdcSacAddress:
    process.env.NEXT_PUBLIC_USDC_SAC_ADDRESS ||
    "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  escrowContractId: process.env.NEXT_PUBLIC_ESCROW_CONTRACT_ID || "",
  friendbotUrl: "https://friendbot.stellar.org",
  explorerBaseUrl: "https://stellar.expert/explorer/testnet",
  limits: {
    maxDirectRecipientsPerTx: 100,
    maxEscrowRecipientsPerBatch: 25,
    stellarDecimals: 7,
    stroopsPerUnit: 10_000_000n,
  },
} as const;

export function getStellarAsset(assetCode: SupportedAssetCode): Asset {
  if (assetCode === "XLM") {
    return Asset.native();
  }
  return new Asset("USDC", STELLAR_CONFIG.usdcIssuer);
}

export function getTokenSacAddress(assetCode: SupportedAssetCode): string {
  if (assetCode === "USDC") {
    return STELLAR_CONFIG.usdcSacAddress;
  }
  // Native XLM SAC on Stellar Testnet can be derived deterministically via Asset.native().contractId(Networks.TESTNET)
  return Asset.native().contractId(STELLAR_CONFIG.networkPassphrase);
}

export function getExplorerTxUrl(txHash: string): string {
  return `${STELLAR_CONFIG.explorerBaseUrl}/tx/${encodeURIComponent(txHash)}`;
}

export function getExplorerAccountUrl(address: string): string {
  return `${STELLAR_CONFIG.explorerBaseUrl}/account/${encodeURIComponent(address)}`;
}

export function getExplorerContractUrl(contractId: string): string {
  return `${STELLAR_CONFIG.explorerBaseUrl}/contract/${encodeURIComponent(contractId)}`;
}
