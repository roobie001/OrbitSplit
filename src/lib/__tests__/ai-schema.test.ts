import { describe, expect, it } from "vitest";
import {
  AiDistributionResponseSchema,
  ParseDistributionRequestSchema,
} from "../ai/schema";

describe("AI distribution schemas", () => {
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
});
