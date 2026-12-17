import { NextResponse } from "next/server";
import { z } from "zod";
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
    const { id } = await context.params;
    const body = await request.json();
    const parsed = PatchDistributionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const updated = await updateDistributionStatus(id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: "Distribution not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ distribution: updated });
  } catch (err) {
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
