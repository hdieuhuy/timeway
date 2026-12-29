import { NextResponse, type NextRequest } from "next/server";
import { DEMO_VN_PLACES } from "@/constants/vietnam-map";
import { placeDetailsQuerySchema } from "@/features/routing/schemas/routes-api.schema";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

interface GooglePlaceDetailsResponse {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const placeId = request.nextUrl.searchParams.get("placeId") ?? "";
  const parsed = placeDetailsQuerySchema.safeParse({ placeId });

  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Thiếu mã địa điểm placeId." } },
      { status: 400 },
    );
  }

  const demoMatch = DEMO_VN_PLACES.find((item) => item.placeId === parsed.data.placeId);
  const env = getServerEnv();

  if (!env.isLiveGoogleApiEnabled || demoMatch) {
    if (!demoMatch) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Không tìm thấy địa điểm." } },
        { status: 404 },
      );
    }
    return NextResponse.json({ place: demoMatch });
  }

  try {
    const response = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(parsed.data.placeId)}?languageCode=vi`,
      {
        headers: {
          "X-Goog-Api-Key": env.googleMapsServerApiKey,
          "X-Goog-FieldMask": "id,displayName,formattedAddress,location",
        },
        signal: AbortSignal.timeout(8000),
      },
    );

    const json = (await response.json()) as GooglePlaceDetailsResponse;
    if (!response.ok || !json.location?.latitude || !json.location?.longitude) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Không lấy được tọa độ địa điểm." } },
        { status: 404 },
      );
    }

    return NextResponse.json({
      place: {
        placeId: json.id ?? parsed.data.placeId,
        name: json.displayName?.text ?? "Địa điểm đã chọn",
        address: json.formattedAddress ?? "",
        location: {
          lat: json.location.latitude,
          lng: json.location.longitude,
        },
      },
    });
  } catch (error) {
    logger.error("API:/api/places/details", "Failed fetching place details", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { error: { code: "GOOGLE_API_ERROR", message: "Lỗi khi lấy chi tiết địa điểm." } },
      { status: 502 },
    );
  }
}
