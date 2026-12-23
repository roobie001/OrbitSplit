import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isValidStellarPublicKey } from "@/lib/allocation/engine";
import {
  OwnershipError,
  requireAuthenticatedWallet,
} from "@/lib/auth/session";
import {
  listEscrowBatches,
  upsertEscrowBatchRecord,
} from "@/lib/db/repository";

const UpsertEscrowSchema = z.object({
  distributionId: z.string().nullable().optional(),
  contractId: z.string().trim().min(56).max(56),
  batchId: z.number().int().nonnegative(),
  ownerWallet: z.string().trim().refine(isValidStellarPublicKey),
  tokenAddress: z.string().trim().min(56).max(56),
  assetCode: z.enum(["USDC", "XLM"]),
  label: z.string().max(120).nullable().optional(),
  totalFundedStroops: z.string().regex(/^\d+$/),
  claimedStroops: z.string().regex(/^\d+$/).optional(),
  refundedStroops: z.string().regex(/^\d+$/).optional(),
  status: z.enum([
    "draft",
    "funded",
    "awaiting_release",
    "released",
    "partially_claimed",
    "completed",
    "expired",
    "refunded",
  ]),
  expiryTimestamp: z.string().min(1),
  createTxHash: z.string().nullable().optional(),
  releaseTxHash: z.string().nullable().optional(),
  refundTxHash: z.string().nullable().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const requestedWallet = request.nextUrl.searchParams.get("wallet");
    const auth = await requireAuthenticatedWallet(request, requestedWallet);
    if (!auth.ok) return auth.response;

    const batches = await listEscrowBatches(auth.wallet);
    return NextResponse.json({ batches });
  } catch (err) {
    if (err instanceof OwnershipError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list escrow batches." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = UpsertEscrowSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const auth = await requireAuthenticatedWallet(
      request,
      parsed.data.ownerWallet
    );
    if (!auth.ok) return auth.response;

    const batch = await upsertEscrowBatchRecord({
      ...parsed.data,
      ownerWallet: auth.wallet,
    });
    return NextResponse.json({ batch }, { status: 201 });
  } catch (err) {
    if (err instanceof OwnershipError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to store escrow batch." },
      { status: 500 }
    );
  }
}
