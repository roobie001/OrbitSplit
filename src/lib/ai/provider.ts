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
4. If the total amount is missing in a percentage distribution, set "totalAmount": null and add to "missingInfo" and "clarificationQuestions".
5. If both fixed amounts and percentages conflict, explain the conflict in "conflicts" and ask for clarification.
6. Return ONLY raw valid JSON with no markdown code fences.`;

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
      return JSON.parse(withoutFences.slice(start, end + 1));
    }
    throw new Error("AI response did not contain valid JSON.");
  }
}

/**
 * Deterministic post-validation guard:
 * Prevents hallucinated Stellar addresses that did not appear in the prompt or saved address book,
 * and validates any provided addresses with StrKey.
 */
function sanitizeParsedResult(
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

  const recipients = parsed.recipients.map((rec) => {
    let addr = (rec.address || "").trim();
    if (addr) {
      if (!StrKey.isValidEd25519PublicKey(addr)) {
        conflicts.push(
          `Address "${addr}" for ${rec.name} is not a valid Stellar public key and was cleared.`
        );
        addr = "";
      } else if (!allowedAddresses.has(addr)) {
        conflicts.push(
          `Address for ${rec.name} was not present in your prompt or saved recipients and was cleared for safety.`
        );
        addr = "";
      }
    }

    if (!addr) {
      const msg = `Missing Stellar wallet address for ${rec.name}.`;
      if (!missingInfo.includes(msg)) missingInfo.push(msg);
    }

    return {
      ...rec,
      address: addr,
      amount: rec.amount !== undefined ? String(rec.amount) : undefined,
      percentage:
        rec.percentage !== undefined ? String(rec.percentage) : undefined,
    };
  });

  if (parsed.allocationMethod === "percentage") {
    const pctSum = recipients.reduce(
      (sum, r) => sum + (Number(r.percentage) || 0),
      0
    );
    if (Math.abs(pctSum - 100) > 0.0001) {
      const msg = `Percentages currently sum to ${pctSum}% instead of 100%.`;
      if (!conflicts.includes(msg)) conflicts.push(msg);
    }
    if (!parsed.totalAmount) {
      const msg = "Missing total distribution amount.";
      if (!missingInfo.includes(msg)) missingInfo.push(msg);
    }
  }

  return {
    ...parsed,
    totalAmount:
      parsed.totalAmount !== null && parsed.totalAmount !== undefined
        ? String(parsed.totalAmount)
        : null,
    recipients,
    missingInfo,
    conflicts,
    clarificationQuestions,
  };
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

    const parsed = AiDistributionResponseSchema.parse(extractJsonObject(content));
    return sanitizeParsedResult(parsed, input);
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

    const parsed = AiDistributionResponseSchema.parse(extractJsonObject(content));
    return sanitizeParsedResult(parsed, input);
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

    const parsed = AiDistributionResponseSchema.parse(extractJsonObject(content));
    return sanitizeParsedResult(parsed, input);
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
