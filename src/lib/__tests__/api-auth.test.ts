import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { POST as challengeRoute } from "@/app/api/auth/challenge/route";
import { POST as verifyRoute } from "@/app/api/auth/verify/route";
import { GET as sessionRoute } from "@/app/api/auth/session/route";
import {
  DELETE as deleteRecipientRoute,
  GET as getRecipientsRoute,
  POST as postRecipientRoute,
} from "@/app/api/recipients/route";
import {
  GET as getDistributionsRoute,
  POST as postDistributionsRoute,
} from "@/app/api/distributions/route";
import { PATCH as patchDistributionRoute } from "@/app/api/distributions/[id]/route";
import {
  GET as getTransactionsRoute,
  POST as postTransactionsRoute,
} from "@/app/api/transactions/route";
import {
  GET as getEscrowRoute,
  POST as postEscrowRoute,
} from "@/app/api/escrow/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { STELLAR_CONFIG } from "@/lib/stellar/config";

const userA = Keypair.random();
const userB = Keypair.random();
const recipientAddr = Keypair.random().publicKey();

let tmpDbPath = "";
const prevSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const prevServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const prevAuthSecret = process.env.AUTH_SECRET;
const prevLocalDbPath = process.env.ORBITSPLIT_LOCAL_DB_PATH;

async function authenticateAs(kp: Keypair): Promise<string> {
  const wallet = kp.publicKey();
  const chalRes = await challengeRoute(
    new Request("http://localhost/api/auth/challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wallet }),
    })
  );
  expect(chalRes.status).toBe(200);
  const { challengeXdr, challengeToken } = (await chalRes.json()) as {
    challengeXdr: string;
    challengeToken: string;
  };

  const tx = TransactionBuilder.fromXDR(
    challengeXdr,
    STELLAR_CONFIG.networkPassphrase
  );
  tx.sign(kp);

  const verRes = await verifyRoute(
    new Request("http://localhost/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        wallet,
        challengeToken,
        signedChallengeXdr: tx.toXDR(),
      }),
    })
  );
  expect(verRes.status).toBe(200);
  const setCookie = verRes.headers.get("set-cookie") || "";
  const match = setCookie.match(
    new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`)
  );
  expect(match?.[1]).toBeTruthy();
  return `${SESSION_COOKIE_NAME}=${match![1]}`;
}

describe("API wallet-signature authentication and cross-user isolation", () => {
  beforeAll(() => {
    tmpDbPath = path.join(
      os.tmpdir(),
      `orbitsplit-auth-test-${Date.now()}-${Math.random().toString(36).slice(2)}.json`
    );
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.AUTH_SECRET = "test-only-auth-secret-for-vitest";
    process.env.ORBITSPLIT_LOCAL_DB_PATH = tmpDbPath;
  });

  afterAll(async () => {
    if (prevSupabaseUrl !== undefined) {
      process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupabaseUrl;
    } else {
      delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    }
    if (prevServiceKey !== undefined) {
      process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceKey;
    } else {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }
    if (prevAuthSecret !== undefined) {
      process.env.AUTH_SECRET = prevAuthSecret;
    } else {
      delete process.env.AUTH_SECRET;
    }
    if (prevLocalDbPath !== undefined) {
      process.env.ORBITSPLIT_LOCAL_DB_PATH = prevLocalDbPath;
    } else {
      delete process.env.ORBITSPLIT_LOCAL_DB_PATH;
    }
    await fs.rm(tmpDbPath, { force: true }).catch(() => {});
  });

  it("rejects unauthenticated requests, spoofed headers, and forged signatures with 401", async () => {
    const unauthReq = new NextRequest("http://localhost/api/recipients", {
      headers: { "x-wallet-address": userA.publicKey() },
    });
    expect((await getRecipientsRoute(unauthReq)).status).toBe(401);

    expect(
      (
        await getDistributionsRoute(
          new NextRequest(
            `http://localhost/api/distributions?wallet=${userA.publicKey()}`
          )
        )
      ).status
    ).toBe(401);

    expect(
      (
        await getTransactionsRoute(
          new NextRequest("http://localhost/api/transactions")
        )
      ).status
    ).toBe(401);

    expect(
      (
        await getEscrowRoute(new NextRequest("http://localhost/api/escrow"))
      ).status
    ).toBe(401);

    // Challenge signed by wrong keypair fails verification
    const chalRes = await challengeRoute(
      new Request("http://localhost/api/auth/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallet: userA.publicKey() }),
      })
    );
    const { challengeXdr, challengeToken } = (await chalRes.json()) as {
      challengeXdr: string;
      challengeToken: string;
    };
    const tx = TransactionBuilder.fromXDR(
      challengeXdr,
      STELLAR_CONFIG.networkPassphrase
    );
    tx.sign(userB); // wrong signer!

    const forgedVerify = await verifyRoute(
      new Request("http://localhost/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wallet: userA.publicKey(),
          challengeToken,
          signedChallengeXdr: tx.toXDR(),
        }),
      })
    );
    expect(forgedVerify.status).toBe(401);
  });

  it("binds reads, writes, updates, and deletes strictly to the authenticated wallet owner", async () => {
    const cookieA = await authenticateAs(userA);
    const cookieB = await authenticateAs(userB);

    const sessionResA = await sessionRoute(
      new Request("http://localhost/api/auth/session", {
        headers: { cookie: cookieA },
      })
    );
    expect(await sessionResA.json()).toEqual({
      authenticated: true,
      wallet: userA.publicKey(),
    });

    // User A creates a saved recipient
    const createRecRes = await postRecipientRoute(
      new Request("http://localhost/api/recipients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: cookieA,
        },
        body: JSON.stringify({
          ownerWallet: userA.publicKey(),
          name: "User A Contractor",
          walletAddress: recipientAddr,
        }),
      })
    );
    expect(createRecRes.status).toBe(201);
    const { recipient } = (await createRecRes.json()) as {
      recipient: { id: string };
    };

    // User A creates a distribution, transaction, and escrow batch
    const createDistRes = await postDistributionsRoute(
      new Request("http://localhost/api/distributions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify({
          idempotencyKey: "dist-auth-test-1",
          ownerWallet: userA.publicKey(),
          title: "User A Payroll",
          assetCode: "XLM",
          allocationMethod: "percentage",
          paymentMode: "direct",
          totalAmount: "100.0000000",
          totalStroops: "1000000000",
          status: "awaiting_approval",
          recipients: [
            {
              recipientName: "Contractor",
              recipientAddress: recipientAddr,
              amount: "100.0000000",
              amountStroops: "1000000000",
              percentage: "100",
            },
          ],
        }),
      })
    );
    expect(createDistRes.status).toBe(201);
    const { distribution } = (await createDistRes.json()) as {
      distribution: { id: string };
    };

    const txHash = "a".repeat(64);
    const createTxRes = await postTransactionsRoute(
      new Request("http://localhost/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify({
          ownerWallet: userA.publicKey(),
          distributionId: distribution.id,
          distributionTitle: "User A Payroll",
          txHash,
          txType: "direct_payment",
          assetCode: "XLM",
          totalAmount: "100.0000000",
          recipientCount: 1,
          status: "confirmed",
        }),
      })
    );
    expect(createTxRes.status).toBe(201);

    const createEscrowRes = await postEscrowRoute(
      new Request("http://localhost/api/escrow", {
        method: "POST",
        headers: { "Content-Type": "application/json", cookie: cookieA },
        body: JSON.stringify({
          distributionId: distribution.id,
          contractId:
            STELLAR_CONFIG.escrowContractId ||
            "CA5LMNJNMWR5E6TIDQMU27F2JLQCJZQXBVFT26ENHOJ5HKQIJQC7OMOZ",
          batchId: 77,
          ownerWallet: userA.publicKey(),
          tokenAddress:
            STELLAR_CONFIG.usdcSacAddress ||
            "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
          assetCode: "XLM",
          label: "User A Batch",
          totalFundedStroops: "1000000000",
          status: "funded",
          expiryTimestamp: new Date(Date.now() + 3600_000).toISOString(),
        }),
      })
    );
    expect(createEscrowRes.status).toBe(201);

    // User B cannot read User A's recipients (neither unfiltered nor via ?wallet=UserA)
    const bListRec = await getRecipientsRoute(
      new NextRequest("http://localhost/api/recipients", {
        headers: { cookie: cookieB },
      })
    );
    expect(bListRec.status).toBe(200);
    expect((await bListRec.json()).recipients).toEqual([]);

    const bQueryARec = await getRecipientsRoute(
      new NextRequest(
        `http://localhost/api/recipients?wallet=${userA.publicKey()}`,
        { headers: { cookie: cookieB } }
      )
    );
    expect(bQueryARec.status).toBe(403);

    // User B cannot delete User A's recipient
    const bDelARec = await deleteRecipientRoute(
      new NextRequest(
        `http://localhost/api/recipients?id=${encodeURIComponent(recipient.id)}`,
        { method: "DELETE", headers: { cookie: cookieB } }
      )
    );
    expect(bDelARec.status).toBe(403);

    // User B cannot read or mutate User A's distributions, transactions, or escrow batches
    expect(
      (
        await getDistributionsRoute(
          new NextRequest(
            `http://localhost/api/distributions?wallet=${userA.publicKey()}`,
            { headers: { cookie: cookieB } }
          )
        )
      ).status
    ).toBe(403);

    const bListDist = await getDistributionsRoute(
      new NextRequest("http://localhost/api/distributions", {
        headers: { cookie: cookieB },
      })
    );
    expect(bListDist.status).toBe(200);
    expect((await bListDist.json()).distributionCount).toBe(0);

    expect(
      (
        await patchDistributionRoute(
          new Request(
            `http://localhost/api/distributions/${distribution.id}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json", cookie: cookieB },
              body: JSON.stringify({ status: "cancelled" }),
            }
          ),
          { params: Promise.resolve({ id: distribution.id }) }
        )
      ).status
    ).toBe(403);

    expect(
      (
        await getTransactionsRoute(
          new NextRequest(
            `http://localhost/api/transactions?wallet=${userA.publicKey()}`,
            { headers: { cookie: cookieB } }
          )
        )
      ).status
    ).toBe(403);

    expect(
      (
        await getEscrowRoute(
          new NextRequest(
            `http://localhost/api/escrow?wallet=${userA.publicKey()}`,
            { headers: { cookie: cookieB } }
          )
        )
      ).status
    ).toBe(403);

    // User A still has their recipient and can delete it
    const aListRec = await getRecipientsRoute(
      new NextRequest("http://localhost/api/recipients", {
        headers: { cookie: cookieA },
      })
    );
    expect((await aListRec.json()).recipients).toHaveLength(1);

    const aDelRec = await deleteRecipientRoute(
      new NextRequest(
        `http://localhost/api/recipients?id=${encodeURIComponent(recipient.id)}`,
        { method: "DELETE", headers: { cookie: cookieA } }
      )
    );
    expect(aDelRec.status).toBe(200);
  });
});
