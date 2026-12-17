import { describe, expect, it } from "vitest";
import {
  Account,
  Asset,
  Keypair,
  Memo,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "../stellar/config";

describe("Stellar direct payment transaction construction", () => {
  it("constructs a multi-operation USDC payment transaction on Testnet", () => {
    const sender = Keypair.random();
    const rec1 = Keypair.random().publicKey();
    const rec2 = Keypair.random().publicKey();

    const account = new Account(sender.publicKey(), "100");
    const usdc = new Asset("USDC", STELLAR_CONFIG.usdcIssuer);

    const tx = new TransactionBuilder(account, {
      fee: "200",
      networkPassphrase: STELLAR_CONFIG.networkPassphrase,
    })
      .addOperation(
        Operation.payment({
          destination: rec1,
          asset: usdc,
          amount: "1500.0000000",
        })
      )
      .addOperation(
        Operation.payment({
          destination: rec2,
          asset: usdc,
          amount: "500.0000000",
        })
      )
      .addMemo(Memo.text("OrbitSplit Test"))
      .setTimeout(180)
      .build();

    expect(tx.operations).toHaveLength(2);
    expect(tx.networkPassphrase).toBe(STELLAR_CONFIG.networkPassphrase);
    tx.sign(sender);
    expect(tx.signatures).toHaveLength(1);
    expect(tx.hash().toString("hex")).toHaveLength(64);
  });
});
