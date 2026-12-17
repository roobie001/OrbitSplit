import { describe, expect, it } from "vitest";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { calculateAllocationPlan } from "../allocation/engine";
import { STELLAR_CONFIG } from "../stellar/config";
import {
  buildDirectPaymentTransactions,
  preflightDirectPayment,
  submitAndConfirmDirectPayment,
} from "../stellar/direct-payment";
import {
  buildClaimBatchTx,
  buildCreateEscrowBatchTx,
  buildReleaseBatchTx,
  fetchOnChainEscrowBatch,
  submitAndConfirmSorobanTx,
} from "../stellar/escrow-client";
import { verifyTransactionOnHorizon } from "../stellar/horizon";

const runLive = process.env.RUN_TESTNET_E2E === "1";

async function fundViaFriendbot(publicKey: string): Promise<void> {
  const res = await fetch(
    `${STELLAR_CONFIG.friendbotUrl}?addr=${encodeURIComponent(publicKey)}`
  );
  if (!res.ok) {
    throw new Error(`Friendbot failed for ${publicKey}: ${await res.text()}`);
  }
}

describe.skipIf(!runLive)("Stellar Testnet E2E Integration", () => {
  it("executes a real bulk direct XLM payment and a full Soroban escrow create -> release -> claim flow", async () => {
    const owner = Keypair.random();
    const alice = Keypair.random();
    const bob = Keypair.random();

    // 1. Fund ephemeral Testnet accounts via Friendbot
    await Promise.all([
      fundViaFriendbot(owner.publicKey()),
      fundViaFriendbot(alice.publicKey()),
      fundViaFriendbot(bob.publicKey()),
    ]);

    // 2. Deterministic allocation plan (100 XLM split 60% / 40%)
    const plan = calculateAllocationPlan({
      asset: "XLM",
      allocationMethod: "percentage",
      paymentMode: "direct",
      totalAmount: "100",
      senderAddress: owner.publicKey(),
      recipients: [
        {
          id: "alice",
          name: "Alice",
          address: alice.publicKey(),
          percentage: "60",
        },
        {
          id: "bob",
          name: "Bob",
          address: bob.publicKey(),
          percentage: "40",
        },
      ],
    });
    expect(plan.valid).toBe(true);

    // 3. Direct payment preflight + build + sign + submit + Horizon verification
    const preflight = await preflightDirectPayment(
      owner.publicKey(),
      "XLM",
      plan.recipients
    );
    expect(preflight.ready).toBe(true);

    const groups = await buildDirectPaymentTransactions({
      senderAddress: owner.publicKey(),
      asset: "XLM",
      recipients: plan.recipients,
      memoText: "OrbitSplit E2E",
    });
    expect(groups).toHaveLength(1);

    const directTx = TransactionBuilder.fromXDR(
      groups[0].xdr,
      STELLAR_CONFIG.networkPassphrase
    );
    directTx.sign(owner);
    const directRes = await submitAndConfirmDirectPayment(directTx.toXDR(), 0);
    expect(directRes.confirmed).toBe(true);
    expect(directRes.successful).toBe(true);

    const horizonCheck = await verifyTransactionOnHorizon(directRes.txHash);
    expect(horizonCheck.found).toBe(true);
    expect(horizonCheck.successful).toBe(true);

    // 4. Soroban Escrow: create_batch -> get_batch -> release_batch -> claim (Alice)
    const contractId =
      process.env.NEXT_PUBLIC_ESCROW_CONTRACT_ID ||
      "CA5LMNJNMWR5E6TIDQMU27F2JLQCJZQXBVFT26ENHOJ5HKQIJQC7OMOZ";
    const expiryTimestamp = Math.floor(Date.now() / 1000) + 3600;

    const createXdr = await buildCreateEscrowBatchTx({
      ownerAddress: owner.publicKey(),
      asset: "XLM",
      recipients: plan.recipients,
      expiryTimestamp,
      label: "OrbitSplit E2E Batch",
      contractId,
    });
    const createTx = TransactionBuilder.fromXDR(
      createXdr,
      STELLAR_CONFIG.networkPassphrase
    );
    createTx.sign(owner);
    const createRes = await submitAndConfirmSorobanTx(createTx.toXDR());
    expect(createRes.confirmed).toBe(true);
    expect(createRes.successful).toBe(true);
    const batchId = Number(createRes.returnValue);
    expect(batchId).toBeGreaterThan(0);

    // Release batch
    const releaseXdr = await buildReleaseBatchTx({
      ownerAddress: owner.publicKey(),
      batchId,
      contractId,
    });
    const releaseTx = TransactionBuilder.fromXDR(
      releaseXdr,
      STELLAR_CONFIG.networkPassphrase
    );
    releaseTx.sign(owner);
    const releaseRes = await submitAndConfirmSorobanTx(releaseTx.toXDR());
    expect(releaseRes.confirmed).toBe(true);
    expect(releaseRes.successful).toBe(true);

    // Alice claims her 60 XLM
    const claimXdr = await buildClaimBatchTx({
      recipientAddress: alice.publicKey(),
      batchId,
      contractId,
    });
    const claimTx = TransactionBuilder.fromXDR(
      claimXdr,
      STELLAR_CONFIG.networkPassphrase
    );
    claimTx.sign(alice);
    const claimRes = await submitAndConfirmSorobanTx(claimTx.toXDR());
    expect(claimRes.confirmed).toBe(true);
    expect(claimRes.successful).toBe(true);

    // Verify on-chain escrow batch state
    const onChain = await fetchOnChainEscrowBatch(batchId, {
      contractId,
      readerAddress: owner.publicKey(),
    });
    expect(onChain.released).toBe(true);
    expect(onChain.claimedCount).toBe(1);
    expect(onChain.totalClaimedStroops).toBe(600_000_000n);
    expect(onChain.remainingStroops).toBe(400_000_000n);
    expect(onChain.lifecycle).toBe("partially_claimed");

    console.log(
      JSON.stringify(
        {
          contractId,
          batchId,
          directTxHash: directRes.txHash,
          escrowCreateTxHash: createRes.txHash,
          escrowReleaseTxHash: releaseRes.txHash,
          escrowClaimTxHash: claimRes.txHash,
        },
        null,
        2
      )
    );
  }, 120_000);
});
