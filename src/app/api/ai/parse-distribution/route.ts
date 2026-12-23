import { NextResponse } from "next/server";
import {
  AIConfigurationError,
  AIResponseValidationError,
  createAIParserProvider,
  isAIConfigured,
} from "@/lib/ai/provider";
import { ParseDistributionRequestSchema } from "@/lib/ai/schema";

export async function GET() {
  return NextResponse.json({
    configured: isAIConfigured(),
    provider: process.env.AI_PROVIDER || "openai",
  });
}

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const validation = ParseDistributionRequestSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          error: "Invalid request payload.",
          details: validation.error.issues.map((i) => i.message),
        },
        { status: 400 }
      );
    }

    const provider = createAIParserProvider();
    const result = await provider.parseDistribution(validation.data);

    return NextResponse.json({
      configured: true,
      provider: provider.name,
      parsed: result,
    });
  } catch (err) {
    if (err instanceof AIConfigurationError) {
      return NextResponse.json(
        {
          configured: false,
          error: err.message,
        },
        { status: 503 }
      );
    }

    if (err instanceof AIResponseValidationError) {
      return NextResponse.json(
        {
          configured: isAIConfigured(),
          error: err.message,
        },
        { status: err.statusCode }
      );
    }

    return NextResponse.json(
      {
        configured: isAIConfigured(),
        error:
          err instanceof Error
            ? err.message
            : "Failed to parse distribution instruction.",
      },
      { status: 502 }
    );
  }
}
