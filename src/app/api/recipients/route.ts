import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isValidStellarPublicKey } from "@/lib/allocation/engine";
import {
  OwnershipError,
  requireAuthenticatedWallet,
} from "@/lib/auth/session";
import {
  deleteSavedRecipient,
  listSavedRecipients,
  upsertSavedRecipient,
} from "@/lib/db/repository";

const CreateRecipientSchema = z.object({
  ownerWallet: z.string().trim().refine(isValidStellarPublicKey, {
    message: "Invalid owner Stellar public key.",
  }),
  name: z.string().trim().min(1, "Recipient name is required.").max(80),
  walletAddress: z.string().trim().refine(isValidStellarPublicKey, {
    message: "Invalid recipient Stellar public key.",
  }),
  roleLabel: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(300).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const requestedWallet = request.nextUrl.searchParams.get("wallet");
    const auth = await requireAuthenticatedWallet(request, requestedWallet);
    if (!auth.ok) return auth.response;

    const recipients = await listSavedRecipients(auth.wallet);
    return NextResponse.json({ recipients });
  } catch (err) {
    if (err instanceof OwnershipError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load recipients." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateRecipientSchema.safeParse(body);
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

    const recipient = await upsertSavedRecipient({
      ...parsed.data,
      ownerWallet: auth.wallet,
    });
    return NextResponse.json({ recipient }, { status: 201 });
  } catch (err) {
    if (err instanceof OwnershipError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save recipient." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireAuthenticatedWallet(request);
    if (!auth.ok) return auth.response;

    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing recipient id." }, { status: 400 });
    }

    const result = await deleteSavedRecipient(id, auth.wallet);
    if (result === "not_found") {
      return NextResponse.json(
        { error: "Recipient not found." },
        { status: 404 }
      );
    }
    if (result === "forbidden") {
      return NextResponse.json(
        { error: "Forbidden: you cannot delete another wallet's recipient." },
        { status: 403 }
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    if (err instanceof OwnershipError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete recipient." },
      { status: 500 }
    );
  }
}
