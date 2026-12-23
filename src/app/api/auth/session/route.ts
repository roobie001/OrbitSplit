import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getAuthenticatedWallet,
} from "@/lib/auth/session";

export async function GET(request: Request) {
  const wallet = await getAuthenticatedWallet(request);
  return NextResponse.json({
    authenticated: Boolean(wallet),
    wallet,
  });
}

export async function DELETE() {
  const response = NextResponse.json({
    authenticated: false,
    wallet: null,
  });
  return clearSessionCookie(response);
}
