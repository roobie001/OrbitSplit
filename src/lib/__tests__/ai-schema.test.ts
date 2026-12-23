import { describe, expect, it } from "vitest";
import { Keypair } from "@stellar/stellar-sdk";
import {
  AIResponseValidationError,
  parseAndSanitizeAiResponse,
} from "../ai/provider";
import {
  AiDistributionResponseSchema,
  ParseDistributionRequestSchema,
} from "../ai/schema";
import { calculateAllocationPlan } from "../allocation/engine";

describe("AI distribution schemas & parser normalization", () => {
  it("validates structured AI distribution output", () => {
    const sample = {
      title: "Contributor Split",
      asset: "USDC",
      totalAmount: "5000",
      allocationMethod: "percentage",
      paymentModeSuggestion: "direct",
      recipients: [
        { name: "Project Lead", address: "", percentage: 30 },
        { name: "Designer", address: "", percentage: 25 },
        { name: "Backend Developer", address: "", percentage: 20 },
        { name: "Frontend Developer", address: "", percentage: 15 },
        { name: "Tester", address: "", percentage: 10 },
      ],
      missingInfo: ["Missing Stellar wallet addresses for 5 recipients"],
      conflicts: [],
      clarificationQuestions: ["Please provide Stellar G... addresses."],
      explanation: "Split 5,000 USDC across 5 roles summing to 100%.",
    };

    const parsed = AiDistributionResponseSchema.safeParse(sample);
    expect(parsed.success).toBe(true);
  });

  it("rejects empty instruction prompts", () => {
    const res = ParseDistributionRequestSchema.safeParse({ instruction: "hi" });
    expect(res.success).toBe(false);
  });

  it("1. normalizes three unnamed recipients and produces exact deterministic splits", () => {
    const rawAiJson = JSON.stringify({
      title: "XLM Three-Way Split",
      asset: "XLM",
      totalAmount: "100",
      allocationMethod: "percentage",
      paymentModeSuggestion: "direct",
      recipients: [
        { name: "", address: "", percentage: 50 },
        { name: "   ", address: "", percentage: 30 },
        { address: "", percentage: 20 },
      ],
      missingInfo: [],
      conflicts: [],
      clarificationQuestions: [],
      explanation: "Split 100 XLM 50/30/20.",
    });

    const parsed = parseAndSanitizeAiResponse(rawAiJson, {
      instruction:
        "Split 100 XLM between three recipients. Allocate 50%, 30%, and 20%.",
    });

    expect(parsed.recipients.map((r) => r.name)).toEqual([
      "Recipient 1",
      "Recipient 2",
      "Recipient 3",
    ]);
    expect(parsed.recipients.map((r) => r.percentage)).toEqual(["50", "30", "20"]);
    expect(parsed.conflicts).toEqual([]);

    const k1 = Keypair.random().publicKey();
    const k2 = Keypair.random().publicKey();
    const k3 = Keypair.random().publicKey();
    const addresses = [k1, k2, k3];

    const calculated = calculateAllocationPlan({
      asset: parsed.asset,
      allocationMethod: "percentage",
      paymentMode: "direct",
      totalAmount: parsed.totalAmount || "0",
      recipients: parsed.recipients.map((rec, i) => ({
        id: `r-${i}`,
        name: rec.name,
        address: addresses[i],
        percentage: rec.percentage,
      })),
    });

    expect(calculated.valid).toBe(true);
    expect(calculated.totalStroops).toBe(1_000_000_000n);
    expect(calculated.recipients.map((a) => a.amountStroops)).toEqual([
      500_000_000n,
      300_000_000n,
      200_000_000n,
    ]);
  });

  it("2. preserves explicitly named recipients", () => {
    const rawAiJson = JSON.stringify({
      title: "Named Team Split",
      asset: "USDC",
      totalAmount: 1000,
      allocationMethod: "percentage",
      recipients: [
        { name: "Alice", address: "", percentage: 60 },
        { name: "Bob", address: "", percentage: 40 },
      ],
    });

    const parsed = parseAndSanitizeAiResponse(rawAiJson, {
      instruction: "Send 1000 USDC: 60% to Alice and 40% to Bob.",
    });

    expect(parsed.recipients.map((r) => r.name)).toEqual(["Alice", "Bob"]);
    expect(parsed.totalAmount).toBe("1000");
  });

  it("3. handles mixed named and unnamed recipients deterministically", () => {
    const rawAiJson = JSON.stringify({
      asset: "XLM",
      totalAmount: "200",
      allocationMethod: "percentage",
      recipients: [
        { name: "Lead", address: "", percentage: 50 },
        { name: "", address: "", percentage: 25 },
        { name: "QA", address: "", percentage: 25 },
      ],
    });

    const parsed = parseAndSanitizeAiResponse(rawAiJson, {
      instruction: "Split 200 XLM: 50% Lead, 25% unnamed, 25% QA.",
    });

    expect(parsed.recipients.map((r) => r.name)).toEqual([
      "Lead",
      "Recipient 2",
      "QA",
    ]);
  });

  it("4. flags invalid percentage totals cleanly", () => {
    const rawAiJson = JSON.stringify({
      asset: "XLM",
      totalAmount: "100",
      allocationMethod: "percentage",
      recipients: [
        { name: "", address: "", percentage: 50 },
        { name: "", address: "", percentage: 30 },
      ],
    });

    const parsed = parseAndSanitizeAiResponse(rawAiJson, {
      instruction: "Split 100 XLM: 50% and 30%.",
    });

    expect(
      parsed.conflicts.some((c) => c.includes("sum to 80% instead of 100%"))
    ).toBe(true);
  });

  it("5. rejects invalid or malformed AI responses without raw Zod crashes", () => {
    expect(() =>
      parseAndSanitizeAiResponse("not json at all", {
        instruction: "Split 100 XLM between three recipients.",
      })
    ).toThrow(AIResponseValidationError);

    expect(() =>
      parseAndSanitizeAiResponse(
        JSON.stringify({ asset: "XLM", allocationMethod: "percentage", recipients: [] }),
        { instruction: "Split 100 XLM between three recipients." }
      )
    ).toThrow(AIResponseValidationError);
  });

  it("6. strips hallucinated Stellar addresses not present in prompt or saved recipients", () => {
    const promptAddr = Keypair.random().publicKey();
    const hallucinatedAddr = Keypair.random().publicKey();

    const rawAiJson = JSON.stringify({
      asset: "XLM",
      totalAmount: "100",
      allocationMethod: "percentage",
      recipients: [
        { name: "Alice", address: promptAddr, percentage: 50 },
        { name: "", address: hallucinatedAddr, percentage: 50 },
      ],
    });

    const parsed = parseAndSanitizeAiResponse(rawAiJson, {
      instruction: `Split 100 XLM 50% to Alice (${promptAddr}) and 50% to partner.`,
    });

    expect(parsed.recipients[0].address).toBe(promptAddr);
    expect(parsed.recipients[1].name).toBe("Recipient 2");
    expect(parsed.recipients[1].address).toBe("");
    expect(
      parsed.conflicts.some((c) => c.includes("cleared for safety"))
    ).toBe(true);
  });
});
