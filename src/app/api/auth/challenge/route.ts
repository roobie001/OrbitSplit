import { NextResponse } from "next/server";
import { z } from "zod";
import { isValidStellarPublicKey } from "@/lib/allocation/engine";
import { AuthError, createAuthChallenge } from "@/lib/auth/session";

const ChallengeRequestSchema = z.object({
  wallet: z
    .string()
    .trim()
    .refine(isValidStellarPublicKey, "Valid Stellar public key is required."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ChallengeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const challenge = createAuthChallenge(parsed.data.wallet);
    return NextResponse.json(challenge);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Failed to create authentication challenge." },
      { status: 500 }
    );
  }
}
