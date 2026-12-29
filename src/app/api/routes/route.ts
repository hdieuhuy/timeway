import { NextResponse, type NextRequest } from "next/server";
import { computeRoutesRequestSchema } from "@/features/routing/schemas/routes-api.schema";
import { computeOptimizedRoutes } from "@/features/routing/services/routing.service";
import { AppError } from "@/lib/app-error";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";

function getClientIp(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const rate = checkRateLimit(`routes:${getClientIp(request)}`, 40, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: { code: "RATE_LIMITED", message: "Quá nhiều yêu cầu tìm đường. Vui lòng thử lại sau." } },
      { status: 429 },
    );
  }

  try {
    const rawBody: unknown = await request.json();
    const parsed = computeRoutesRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: {
            code: "VALIDATION_ERROR",
            message: "Tọa độ điểm đi hoặc điểm đến chưa hợp lệ.",
            details: parsed.error.flatten(),
          },
        },
        { status: 400 },
      );
    }

    const result = await computeOptimizedRoutes(parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof AppError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.userMessage } },
        { status: error.statusCode },
      );
    }
    logger.error("API:/api/routes", "Unexpected failure", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { error: { code: "UNKNOWN_ERROR", message: "Không thể tính toán tuyến đường lúc này." } },
      { status: 500 },
    );
  }
}
