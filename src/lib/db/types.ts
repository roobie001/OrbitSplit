export type DistributionStatus =
  | "draft"
  | "validated"
  | "awaiting_approval"
  | "submitted"
  | "confirmed"
  | "failed"
  | "partially_completed"
  | "cancelled"
  | "funded"
  | "awaiting_release"
  | "released"
  | "partially_claimed"
  | "completed"
  | "expired"
  | "refunded";

export type TransactionType =
  | "direct_payment"
  | "escrow_create"
  | "escrow_release"
  | "escrow_claim"
  | "escrow_refund";

export type TransactionStatus = "submitted" | "confirmed" | "failed";

export interface SavedRecipientRecord {
  id: string;
  ownerWallet: string;
  name: string;
  walletAddress: string;
  roleLabel?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DistributionRecipientRecord {
  id: string;
  distributionId: string;
  ownerWallet: string;
  recipientName: string;
  recipientAddress: string;
  amount: string;
  amountStroops: string;
  percentage: string;
  claimed: boolean;
  claimedAt?: string | null;
  claimTxHash?: string | null;
}

export interface DistributionRecord {
  id: string;
  idempotencyKey?: string | null;
  ownerWallet: string;
  title: string;
  assetCode: "USDC" | "XLM";
  assetIssuer?: string | null;
  allocationMethod: "fixed" | "percentage";
  paymentMode: "direct" | "escrow";
  totalAmount: string;
  totalStroops: string;
  recipientCount: number;
  aiPrompt?: string | null;
  status: DistributionStatus;
  network: "testnet";
  txHash?: string | null;
  escrowBatchId?: number | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
  recipients: DistributionRecipientRecord[];
}

export interface TransactionRecord {
  id: string;
  idempotencyKey?: string | null;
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
  network: "testnet";
  verifiedAt?: string | null;
  createdAt: string;
}

export interface EscrowBatchRecord {
  id: string;
  distributionId?: string | null;
  contractId: string;
  batchId: number;
  ownerWallet: string;
  tokenAddress: string;
  assetCode: "USDC" | "XLM";
  label?: string | null;
  totalFundedStroops: string;
  claimedStroops: string;
  refundedStroops: string;
  status: DistributionStatus;
  expiryTimestamp: string;
  createTxHash?: string | null;
  releaseTxHash?: string | null;
  refundTxHash?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSnapshot {
  storageMode: "supabase" | "local-json";
  totalDistributedUsdc: string;
  totalDistributedXlm: string;
  distributionCount: number;
  activeDistributionsCount: number;
  pendingEscrowUsdc: string;
  pendingEscrowCount: number;
  recentTransactions: TransactionRecord[];
  distributions: DistributionRecord[];
  escrowBatches: EscrowBatchRecord[];
}
