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

const OptionalNullableText = z
  .union([z.string(), z.number()])
  .nullish()
  .transform((value) => {
    if (value === null || value === undefined) return undefined;
    const trimmed = String(value).trim();
    return trimmed.length > 0 ? trimmed : undefined;
  });

export const AiRecipientSchema = z.object({
  name: z
    .string()
    .nullish()
    .transform((value) => (value ? value.trim() : "")),
  address: z
    .string()
    .nullish()
    .transform((value) => (value ? value.trim() : "")),
  amount: OptionalNullableText,
  percentage: OptionalNullableText,
});

export const AiDistributionResponseSchema = z.object({
  title: z
    .string()
    .nullish()
    .transform((value) => {
      const trimmed = value?.trim();
      return trimmed && trimmed.length > 0 ? trimmed : "Untitled Distribution";
    }),
  asset: z.enum(["USDC", "XLM"]).default("USDC"),
  totalAmount: OptionalNullableText.transform((value) => value ?? null),
  allocationMethod: z.enum(["fixed", "percentage"]),
  paymentModeSuggestion: z.enum(["direct", "escrow"]).nullish().default(null),
  recipients: z.array(AiRecipientSchema).min(1),
  missingInfo: z
    .array(z.string())
    .nullish()
    .transform((value) => value ?? []),
  conflicts: z
    .array(z.string())
    .nullish()
    .transform((value) => value ?? []),
  clarificationQuestions: z
    .array(z.string())
    .nullish()
    .transform((value) => value ?? []),
  explanation: z
    .string()
    .nullish()
    .transform((value) => (value ? value.trim() : "")),
});

export type ParseDistributionRequest = z.infer<
  typeof ParseDistributionRequestSchema
>;
export type AiDistributionResponse = z.infer<
  typeof AiDistributionResponseSchema
>;
