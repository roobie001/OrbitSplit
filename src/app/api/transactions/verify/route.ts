import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyTransactionOnHorizon } from "@/lib/stellar/horizon";

const VerifyTxSchema = z.object({
  txHash: z.string().trim().length(64),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = VerifyTxSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide a valid 64-character Stellar transaction hash." },
        { status: 400 }
      );
    }

    const verification = await verifyTransactionOnHorizon(parsed.data.txHash);
    return NextResponse.json({ verification });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to verify transaction on Horizon.",
      },
      { status: 500 }
    );
  }
}
