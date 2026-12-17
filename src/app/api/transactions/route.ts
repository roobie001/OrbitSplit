import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isValidStellarPublicKey } from "@/lib/allocation/engine";
import { listTransactions, recordTransaction } from "@/lib/db/repository";

const RecordTransactionSchema = z.object({
  idempotencyKey: z.string().trim().optional(),
  distributionId: z.string().nullable().optional(),
  distributionTitle: z.string().nullable().optional(),
  ownerWallet: z.string().trim().refine(isValidStellarPublicKey),
  txHash: z.string().trim().length(64, "Stellar transaction hash must be 64 hex chars."),
  txType: z.enum([
    "direct_payment",
    "escrow_create",
    "escrow_release",
    "escrow_claim",
    "escrow_refund",
  ]),
  assetCode: z.enum(["USDC", "XLM"]),
  totalAmount: z.string().trim().min(1),
  recipientCount: z.number().int().positive(),
  status: z.enum(["submitted", "confirmed", "failed"]),
  ledger: z.number().int().positive().nullable().optional(),
  feeCharged: z.string().nullable().optional(),
  verifiedAt: z.string().nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const wallet = request.nextUrl.searchParams.get("wallet");
    const transactions = await listTransactions(wallet);
    return NextResponse.json({ transactions });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list transactions." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = RecordTransactionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const transaction = await recordTransaction(parsed.data);
    return NextResponse.json({ transaction }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to record transaction." },
      { status: 500 }
    );
  }
}
