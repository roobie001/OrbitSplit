import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  Account,
  Keypair,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { isValidStellarPublicKey } from "@/lib/allocation/engine";
import { STELLAR_CONFIG } from "@/lib/stellar/config";

export const SESSION_COOKIE_NAME = "orbitsplit_session";
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const SESSION_TTL_SECONDS = 60 * 60 * 24;

interface ChallengePayload {
  v: 1;
  purpose: "challenge";
  wallet: string;
  txHash: string;
  iat: number;
  exp: number;
}

interface SessionPayload {
  v: 1;
  purpose: "session";
  wallet: string;
  iat: number;
  exp: number;
}

export class AuthError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 401) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

export class OwnershipError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = "OwnershipError";
    this.statusCode = statusCode;
  }
}

declare global {
  var __orbitsplitEphemeralAuthSecret: Buffer | undefined;
  var __orbitsplitConsumedChallenges: Map<string, number> | undefined;
}

function getAuthSecret(): Buffer {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured) {
    return crypto
      .createHash("sha256")
      .update(`orbitsplit-auth:${configured}`)
      .digest();
  }

  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceRole) {
    return crypto
      .createHash("sha256")
      .update(`orbitsplit-auth-derived:${serviceRole}`)
      .digest();
  }

  if (!globalThis.__orbitsplitEphemeralAuthSecret) {
    globalThis.__orbitsplitEphemeralAuthSecret = crypto.randomBytes(32);
  }
  return globalThis.__orbitsplitEphemeralAuthSecret;
}

function getConsumedChallenges(): Map<string, number> {
  if (!globalThis.__orbitsplitConsumedChallenges) {
    globalThis.__orbitsplitConsumedChallenges = new Map<string, number>();
  }
  const now = Date.now();
  for (const [hash, exp] of globalThis.__orbitsplitConsumedChallenges.entries()) {
    if (exp <= now) {
      globalThis.__orbitsplitConsumedChallenges.delete(hash);
    }
  }
  return globalThis.__orbitsplitConsumedChallenges;
}

function signTokenPayload(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyTokenPayload<T>(token: string): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest();

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(sig, "base64url");
  } catch {
    return null;
  }

  if (
    providedSig.length !== expectedSig.length ||
    !crypto.timingSafeEqual(providedSig, expectedSig)
  ) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

/**
 * Creates a SEP-10-style Stellar Testnet authentication challenge transaction
 * (sequence 0, fee 0, never broadcast on-chain) and an HMAC-signed challenge token.
 */
export function createAuthChallenge(walletAddress: string): {
  challengeXdr: string;
  challengeToken: string;
  expiresAt: string;
} {
  const wallet = walletAddress.trim();
  if (!isValidStellarPublicKey(wallet)) {
    throw new AuthError("Invalid Stellar public key.", 400);
  }

  const nonce = crypto.randomBytes(16).toString("hex");
  const tx = new TransactionBuilder(new Account(wallet, "-1"), {
    fee: "0",
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
  })
    .addOperation(
      Operation.manageData({
        name: "orbitsplit_auth",
        value: nonce,
        source: wallet,
      })
    )
    .setTimeout(300)
    .build();

  const now = Date.now();
  const exp = now + CHALLENGE_TTL_MS;
  const payload: ChallengePayload = {
    v: 1,
    purpose: "challenge",
    wallet,
    txHash: tx.hash().toString("hex"),
    iat: now,
    exp,
  };

  return {
    challengeXdr: tx.toXDR(),
    challengeToken: signTokenPayload(payload),
    expiresAt: new Date(exp).toISOString(),
  };
}

/**
 * Verifies the user's Ed25519 signature over the server-issued challenge transaction.
 */
export function verifyAuthChallenge(input: {
  wallet: string;
  challengeToken: string;
  signedChallengeXdr: string;
}): string {
  const wallet = input.wallet.trim();
  if (!isValidStellarPublicKey(wallet)) {
    throw new AuthError("Invalid Stellar public key.", 400);
  }

  const payload = verifyTokenPayload<ChallengePayload>(input.challengeToken);
  if (!payload || payload.v !== 1 || payload.purpose !== "challenge") {
    throw new AuthError("Invalid authentication challenge token.", 401);
  }

  if (payload.wallet !== wallet) {
    throw new AuthError(
      "Challenge wallet does not match signing wallet.",
      403
    );
  }

  if (!Number.isFinite(payload.exp) || Date.now() > payload.exp) {
    throw new AuthError(
      "Authentication challenge expired. Please try verifying again.",
      401
    );
  }

  const consumed = getConsumedChallenges();
  if (consumed.has(payload.txHash)) {
    throw new AuthError("Authentication challenge was already consumed.", 401);
  }

  let tx;
  try {
    tx = TransactionBuilder.fromXDR(
      input.signedChallengeXdr,
      STELLAR_CONFIG.networkPassphrase
    );
  } catch {
    throw new AuthError("Malformed signed challenge transaction XDR.", 400);
  }

  const actualHash = tx.hash();
  if (actualHash.toString("hex") !== payload.txHash) {
    throw new AuthError(
      "Signed transaction hash does not match the issued challenge.",
      401
    );
  }

  if (!("signatures" in tx) || tx.signatures.length === 0) {
    throw new AuthError("Challenge transaction has no signatures.", 401);
  }

  const kp = Keypair.fromPublicKey(wallet);
  const validSignature = tx.signatures.some((decorated) => {
    try {
      return kp.verify(actualHash, decorated.signature());
    } catch {
      return false;
    }
  });

  if (!validSignature) {
    throw new AuthError(
      "Wallet signature verification failed for the provided address.",
      401
    );
  }

  consumed.set(payload.txHash, payload.exp);
  return wallet;
}

export function createSessionToken(walletAddress: string): string {
  const wallet = walletAddress.trim();
  const now = Date.now();
  const payload: SessionPayload = {
    v: 1,
    purpose: "session",
    wallet,
    iat: now,
    exp: now + SESSION_TTL_SECONDS * 1000,
  };
  return signTokenPayload(payload);
}

export function verifySessionToken(token?: string | null): string | null {
  if (!token) return null;
  const payload = verifyTokenPayload<SessionPayload>(token);
  if (!payload || payload.v !== 1 || payload.purpose !== "session") {
    return null;
  }
  if (!Number.isFinite(payload.exp) || Date.now() > payload.exp) {
    return null;
  }
  if (!isValidStellarPublicKey(payload.wallet)) {
    return null;
  }
  return payload.wallet;
}

function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const idx = segment.indexOf("=");
    if (idx === -1) continue;
    const key = segment.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(segment.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getAuthenticatedWallet(
  request?: Request
): Promise<string | null> {
  if (request) {
    const headerToken = parseCookieHeader(
      request.headers.get("cookie"),
      SESSION_COOKIE_NAME
    );
    const verified = verifySessionToken(headerToken);
    if (verified) return verified;
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return verifySessionToken(token);
  } catch {
    return null;
  }
}

export function attachSessionCookie(
  response: NextResponse,
  walletAddress: string
): NextResponse {
  const token = createSessionToken(walletAddress);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}

export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}

/**
 * Enforces an authenticated wallet session on protected API routes.
 * Optionally checks that a caller-supplied target wallet matches the authenticated owner.
 */
export async function requireAuthenticatedWallet(
  request: Request,
  requestedWallet?: string | null
): Promise<
  | { ok: true; wallet: string }
  | { ok: false; response: NextResponse }
> {
  const wallet = await getAuthenticatedWallet(request);
  if (!wallet) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Authentication required. Connect and verify your Stellar wallet session.",
        },
        { status: 401 }
      ),
    };
  }

  const trimmedRequested = requestedWallet?.trim();
  if (trimmedRequested && trimmedRequested !== wallet) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Forbidden: requested wallet does not match your authenticated session.",
        },
        { status: 403 }
      ),
    };
  }

  return { ok: true, wallet };
}
