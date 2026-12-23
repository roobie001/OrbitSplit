import { NextResponse } from "next/server";
import { z } from "zod";
import { isValidStellarPublicKey } from "@/lib/allocation/engine";
import {
  attachSessionCookie,
  AuthError,
  verifyAuthChallenge,
} from "@/lib/auth/session";

const VerifyChallengeSchema = z.object({
  wallet: z
    .string()
    .trim()
    .refine(isValidStellarPublicKey, "Valid Stellar public key is required."),
  challengeToken: z.string().trim().min(10),
  signedChallengeXdr: z.string().trim().min(10),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = VerifyChallengeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }

    const wallet = verifyAuthChallenge(parsed.data);
    const response = NextResponse.json({
      authenticated: true,
      wallet,
    });
    return attachSessionCookie(response, wallet);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Failed to verify wallet signature." },
      { status: 500 }
    );
  }
}
