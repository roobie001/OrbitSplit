import { StrKey } from "@stellar/stellar-sdk";
import {
  AiDistributionResponseSchema,
  type AiDistributionResponse,
  type ParseDistributionRequest,
} from "./schema";

export interface AIParserConfig {
  apiKey: string;
  provider: "openai" | "gemini" | "anthropic" | "openai-compatible";
  model: string;
  baseUrl?: string;
}

export interface AIParserProvider {
  readonly name: string;
  parseDistribution(
    input: ParseDistributionRequest
  ): Promise<AiDistributionResponse>;
}

export class AIConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AIConfigurationError";
  }
}

export class AIResponseValidationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 422) {
    super(message);
    this.name = "AIResponseValidationError";
    this.statusCode = statusCode;
  }
}

const SYSTEM_PROMPT = `You are OrbitSplit's financial instruction parser for Stellar Testnet distributions.
Convert the user's natural language payment instruction into a strict JSON object matching this schema:
{
  "title": string,
  "asset": "USDC" | "XLM",
  "totalAmount": string | null,
  "allocationMethod": "fixed" | "percentage",
  "paymentModeSuggestion": "direct" | "escrow" | null,
  "recipients": [
    {
      "name": string,
      "address": string,
      "amount": string (optional, only if fixed),
      "percentage": number (optional, only if percentage)
    }
  ],
  "missingInfo": string[],
  "conflicts": string[],
  "clarificationQuestions": string[],
  "explanation": string
}

STRICT SAFETY RULES:
1. NEVER invent, guess, or fabricate Stellar public addresses (G...) or contract IDs. Only include an address if the user explicitly wrote it in the instruction or it matches a provided saved recipient name. Otherwise set "address": "" and add a note to "missingInfo".
2. NEVER invent transaction hashes, signatures, or claim that funds have moved.
3. If the instruction uses percentages that do not sum to 100%, record the discrepancy in "conflicts" and "clarificationQuestions".
4. If the user does not provide specific names for recipients, label them sequentially as "Recipient 1", "Recipient 2", "Recipient 3", etc.
5. If the total amount is missing in a percentage distribution, set "totalAmount": null and add to "missingInfo" and "clarificationQuestions".
6. If both fixed amounts and percentages conflict, explain the conflict in "conflicts" and ask for clarification.
7. Return ONLY raw valid JSON with no markdown code fences.`;

function buildUserPrompt(input: ParseDistributionRequest): string {
  const saved =
    input.savedRecipients && input.savedRecipients.length > 0
      ? `\n\nSaved Address Book (only use these addresses if the recipient name matches):\n${input.savedRecipients
          .map((r) => `- ${r.name}: ${r.address}`)
          .join("\n")}`
      : "";

  return `Distribution instruction:\n"""\n${input.instruction}\n"""${saved}`;
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(withoutFences);
  } catch {
    const start = withoutFences.indexOf("{");
    const end = withoutFences.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(withoutFences.slice(start, end + 1));
      } catch {
        throw new AIResponseValidationError(
          "The AI provider returned malformed JSON. Please try again or use Manual Creation.",
          502
        );
      }
    }
    throw new AIResponseValidationError(
      "The AI provider did not return valid JSON. Please try again or use Manual Creation.",
      502
    );
  }
}

function isValidPositiveDecimal(value: string): boolean {
  if (!/^\d+(\.\d+)?$/.test(value)) return false;
  const num = Number(value);
  return Number.isFinite(num) && num > 0;
}

/**
 * Deterministic post-validation guard:
 * Normalizes missing recipient names, prevents hallucinated Stellar addresses that did not
 * appear in the prompt or saved address book, and validates any provided addresses/amounts.
 */
export function sanitizeParsedResult(
  parsed: AiDistributionResponse,
  input: ParseDistributionRequest
): AiDistributionResponse {
  const allowedAddresses = new Set<string>();
  const matches = input.instruction.match(/G[A-Z2-7]{55}/g) || [];
  for (const m of matches) allowedAddresses.add(m);
  for (const r of input.savedRecipients || []) {
    allowedAddresses.add(r.address.trim());
  }

  const missingInfo = [...parsed.missingInfo];
  const conflicts = [...parsed.conflicts];
  const clarificationQuestions = [...parsed.clarificationQuestions];

  const recipients = parsed.recipients.map((rec, index) => {
    const normalizedName = rec.name.trim() || `Recipient ${index + 1}`;
    let addr = (rec.address || "").trim();
    if (addr) {
      if (!StrKey.isValidEd25519PublicKey(addr)) {
        conflicts.push(
          `Address "${addr}" for ${normalizedName} is not a valid Stellar public key and was cleared.`
        );
        addr = "";
      } else if (!allowedAddresses.has(addr)) {
        conflicts.push(
          `Address for ${normalizedName} was not present in your prompt or saved recipients and was cleared for safety.`
        );
        addr = "";
      }
    }

    if (!addr) {
      const msg = `Missing Stellar wallet address for ${normalizedName}.`;
      if (!missingInfo.includes(msg)) missingInfo.push(msg);
    }

    let amount = rec.amount !== undefined ? String(rec.amount).trim() : undefined;
    if (amount !== undefined && !isValidPositiveDecimal(amount)) {
      conflicts.push(
        `Invalid amount "${amount}" for ${normalizedName} was cleared.`
      );
      amount = undefined;
    }

    let percentage =
      rec.percentage !== undefined ? String(rec.percentage).trim() : undefined;
    if (percentage !== undefined) {
      const pctNum = Number(percentage);
      if (
        !/^\d+(\.\d+)?$/.test(percentage) ||
        !Number.isFinite(pctNum) ||
        pctNum <= 0 ||
        pctNum > 100
      ) {
        conflicts.push(
          `Invalid percentage "${percentage}" for ${normalizedName} was cleared.`
        );
        percentage = undefined;
      }
    }

    return {
      ...rec,
      name: normalizedName,
      address: addr,
      amount,
      percentage,
    };
  });

  let normalizedTotal =
    parsed.totalAmount !== null && parsed.totalAmount !== undefined
      ? String(parsed.totalAmount).trim()
      : null;
  if (normalizedTotal !== null && !isValidPositiveDecimal(normalizedTotal)) {
    conflicts.push(
      `Invalid total amount "${normalizedTotal}" was cleared; please verify the total.`
    );
    normalizedTotal = null;
  }

  if (parsed.allocationMethod === "percentage") {
    const pctSum = recipients.reduce(
      (sum, r) => sum + (Number(r.percentage) || 0),
      0
    );
    if (Math.abs(pctSum - 100) > 0.0001) {
      const msg = `Percentages currently sum to ${pctSum}% instead of 100%.`;
      if (!conflicts.includes(msg)) conflicts.push(msg);
    }
    if (!normalizedTotal) {
      const msg = "Missing total distribution amount.";
      if (!missingInfo.includes(msg)) missingInfo.push(msg);
    }
  }

  return {
    ...parsed,
    totalAmount: normalizedTotal,
    recipients,
    missingInfo,
    conflicts,
    clarificationQuestions,
  };
}

/**
 * Parses raw text returned by any AI provider using Zod and applies deterministic sanitization.
 */
export function parseAndSanitizeAiResponse(
  rawText: string,
  input: ParseDistributionRequest
): AiDistributionResponse {
  const rawJson = extractJsonObject(rawText);
  const validated = AiDistributionResponseSchema.safeParse(rawJson);
  if (!validated.success) {
    throw new AIResponseValidationError(
      "The AI response did not match the required distribution structure. Please rephrase your instruction or switch to Manual Creation.",
      422
    );
  }
  return sanitizeParsedResult(validated.data, input);
}

class OpenAICompatibleAIProvider implements AIParserProvider {
  readonly name: string;
  private readonly config: AIParserConfig;

  constructor(config: AIParserConfig) {
    this.config = config;
    this.name = config.provider;
  }

  async parseDistribution(
    input: ParseDistributionRequest
  ): Promise<AiDistributionResponse> {
    const baseUrl = (
      this.config.baseUrl || "https://api.openai.com/v1"
    ).replace(/\/+$/, "");

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(input) },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`AI provider HTTP ${response.status}: ${errText.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("AI provider returned an empty response.");
    }

    return parseAndSanitizeAiResponse(content, input);
  }
}

class GeminiAIProvider implements AIParserProvider {
  readonly name = "gemini";
  private readonly config: AIParserConfig;

  constructor(config: AIParserConfig) {
    this.config = config;
  }

  async parseDistribution(
    input: ParseDistributionRequest
  ): Promise<AiDistributionResponse> {
    const baseUrl = (
      this.config.baseUrl || "https://generativelanguage.googleapis.com/v1beta"
    ).replace(/\/+$/, "");
    const model = this.config.model || "gemini-2.5-flash";

    const response = await fetch(
      `${baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.config.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: buildUserPrompt(input) }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini API HTTP ${response.status}: ${errText.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!content) {
      throw new Error("Gemini API returned an empty response.");
    }

    return parseAndSanitizeAiResponse(content, input);
  }
}

class AnthropicAIProvider implements AIParserProvider {
  readonly name = "anthropic";
  private readonly config: AIParserConfig;

  constructor(config: AIParserConfig) {
    this.config = config;
  }

  async parseDistribution(
    input: ParseDistributionRequest
  ): Promise<AiDistributionResponse> {
    const baseUrl = (
      this.config.baseUrl || "https://api.anthropic.com/v1"
    ).replace(/\/+$/, "");

    const response = await fetch(`${baseUrl}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.config.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.config.model || "claude-3-5-sonnet-latest",
        max_tokens: 1500,
        temperature: 0.1,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildUserPrompt(input) }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Anthropic API HTTP ${response.status}: ${errText.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const content = data.content?.find((c) => c.type === "text")?.text;
    if (!content) {
      throw new Error("Anthropic API returned an empty response.");
    }

    return parseAndSanitizeAiResponse(content, input);
  }
}

export function getAIConfigFromEnv(): AIParserConfig {
  const apiKey = process.env.AI_API_KEY?.trim() || "";
  if (!apiKey) {
    throw new AIConfigurationError(
      "AI_API_KEY is not configured on the server. Configure AI_API_KEY in .env.local or use Manual Creation."
    );
  }

  const rawProvider = (process.env.AI_PROVIDER || "openai").trim().toLowerCase();
  const provider: AIParserConfig["provider"] =
    rawProvider === "gemini" ||
    rawProvider === "anthropic" ||
    rawProvider === "openai-compatible"
      ? rawProvider
      : "openai";

  const defaultModels: Record<AIParserConfig["provider"], string> = {
    openai: "gpt-4o-mini",
    "openai-compatible": "gpt-4o-mini",
    gemini: "gemini-2.5-flash",
    anthropic: "claude-3-5-sonnet-latest",
  };

  return {
    apiKey,
    provider,
    model: process.env.AI_MODEL?.trim() || defaultModels[provider],
    baseUrl: process.env.AI_BASE_URL?.trim() || undefined,
  };
}

export function createAIParserProvider(
  configOverride?: AIParserConfig
): AIParserProvider {
  const config = configOverride ?? getAIConfigFromEnv();
  switch (config.provider) {
    case "gemini":
      return new GeminiAIProvider(config);
    case "anthropic":
      return new AnthropicAIProvider(config);
    case "openai":
    case "openai-compatible":
    default:
      return new OpenAICompatibleAIProvider(config);
  }
}

export function isAIConfigured(): boolean {
  return Boolean(process.env.AI_API_KEY?.trim());
}
