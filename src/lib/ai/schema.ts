import { z } from "zod";

export const ParseDistributionRequestSchema = z.object({
  instruction: z
    .string()
    .trim()
    .min(5, "Please describe the distribution in at least a few words.")
    .max(4000, "Instruction is too long (max 4000 characters)."),
  savedRecipients: z
    .array(
      z.object({
        name: z.string().trim().min(1),
        address: z.string().trim().min(1),
      })
    )
    .max(100)
    .optional(),
});

export const AiRecipientSchema = z.object({
  name: z.string().trim().min(1),
  address: z.string().trim().optional().default(""),
  amount: z.union([z.string(), z.number()]).optional(),
  percentage: z.union([z.string(), z.number()]).optional(),
});

export const AiDistributionResponseSchema = z.object({
  title: z.string().trim().optional().default("Untitled Distribution"),
  asset: z.enum(["USDC", "XLM"]).default("USDC"),
  totalAmount: z.union([z.string(), z.number()]).nullable().optional(),
  allocationMethod: z.enum(["fixed", "percentage"]),
  paymentModeSuggestion: z.enum(["direct", "escrow"]).nullable().optional(),
  recipients: z.array(AiRecipientSchema).min(1),
  missingInfo: z.array(z.string()).optional().default([]),
  conflicts: z.array(z.string()).optional().default([]),
  clarificationQuestions: z.array(z.string()).optional().default([]),
  explanation: z.string().trim().optional().default(""),
});

export type ParseDistributionRequest = z.infer<
  typeof ParseDistributionRequestSchema
>;
export type AiDistributionResponse = z.infer<
  typeof AiDistributionResponseSchema
>;
