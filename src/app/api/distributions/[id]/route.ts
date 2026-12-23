import { NextResponse } from "next/server";
import { z } from "zod";
import {
  OwnershipError,
  requireAuthenticatedWallet,
} from "@/lib/auth/session";
import { updateDistributionStatus } from "@/lib/db/repository";

const PatchDistributionSchema = z.object({
  status: z
    .enum([
      "draft",
      "validated",
      "awaiting_approval",
      "submitted",
      "confirmed",
      "failed",
      "partially_completed",
      "cancelled",
      "funded",
      "awaiting_release",
      "released",
      "partially_claimed",
      "completed",
      "expired",
      "refunded",
    ])
    .optional(),
  txHash: z.string().nullable().optional(),
  escrowBatchId: z.number().int().nonnegative().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuthenticatedWallet(request);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const body = await request.json();
    const parsed = PatchDistributionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const result = await updateDistributionStatus(
      id,
      auth.wallet,
      parsed.data
    );
    if (result.status === "not_found") {
      return NextResponse.json(
        { error: "Distribution not found." },
        { status: 404 }
      );
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        { error: "Forbidden: distribution belongs to another wallet." },
        { status: 403 }
      );
    }

    return NextResponse.json({ distribution: result.distribution });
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
            : "Failed to update distribution.",
      },
      { status: 500 }
    );
  }
}
