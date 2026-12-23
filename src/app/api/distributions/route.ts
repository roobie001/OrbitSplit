import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isValidStellarPublicKey } from "@/lib/allocation/engine";
import {
  OwnershipError,
  requireAuthenticatedWallet,
} from "@/lib/auth/session";
import {
  createDistributionRecord,
  getDashboardSnapshot,
} from "@/lib/db/repository";
import { STELLAR_CONFIG } from "@/lib/stellar/config";

const CreateDistributionSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
  ownerWallet: z.string().trim().refine(isValidStellarPublicKey, {
    message: "Valid owner Stellar public key is required.",
  }),
  title: z.string().trim().min(1).max(120),
  assetCode: z.enum(["USDC", "XLM"]),
  allocationMethod: z.enum(["fixed", "percentage"]),
  paymentMode: z.enum(["direct", "escrow"]),
  totalAmount: z.string().trim().min(1),
  totalStroops: z.string().regex(/^\d+$/),
  aiPrompt: z.string().max(4000).nullable().optional(),
  status: z
    .enum([
      "draft",
      "validated",
      "awaiting_approval",
      "submitted",
      "confirmed",
      "funded",
    ])
    .default("awaiting_approval"),
  recipients: z
    .array(
      z.object({
        recipientName: z.string().trim().min(1).max(80),
        recipientAddress: z.string().trim().refine(isValidStellarPublicKey),
        amount: z.string().trim().min(1),
        amountStroops: z.string().regex(/^\d+$/),
        percentage: z.string().trim().min(1),
      })
    )
    .min(1),
});

export async function GET(request: NextRequest) {
  try {
    const requestedWallet = request.nextUrl.searchParams.get("wallet");
    const auth = await requireAuthenticatedWallet(request, requestedWallet);
    if (!auth.ok) return auth.response;

    const snapshot = await getDashboardSnapshot(auth.wallet);
    return NextResponse.json(snapshot);
  } catch (err) {
    if (err instanceof OwnershipError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load dashboard data.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateDistributionSchema.safeParse(body);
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

    const distribution = await createDistributionRecord({
      ...parsed.data,
      ownerWallet: auth.wallet,
      assetIssuer:
        parsed.data.assetCode === "USDC" ? STELLAR_CONFIG.usdcIssuer : null,
    });

    return NextResponse.json({ distribution }, { status: 201 });
  } catch (err) {
    if (err instanceof OwnershipError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to create distribution record.",
      },
      { status: 500 }
    );
  }
}
