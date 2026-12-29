import { NextResponse, type NextRequest } from "next/server";
import { reverseGeocodeQuerySchema } from "@/features/routing/schemas/routes-api.schema";
import { getServerEnv } from "@/lib/env";

interface GoogleGeocodeResponse {
  results?: Array<{
    place_id?: string;
    formatted_address?: string;
  }>;
}

interface TomTomReverseGeocodeResponse {
  addresses?: Array<{
    address?: { freeformAddress?: string };
  }>;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const parsed = reverseGeocodeQuerySchema.safeParse({
    lat: request.nextUrl.searchParams.get("lat"),
    lng: request.nextUrl.searchParams.get("lng"),
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Tọa độ GPS không hợp lệ." } },
      { status: 400 },
    );
  }

  const { lat, lng } = parsed.data;
  const env = getServerEnv();

  try {
    if (env.isLiveGoogleApiEnabled) {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=vi&key=${encodeURIComponent(env.googleMapsServerApiKey)}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const json = (await response.json()) as GoogleGeocodeResponse;
      const first = json.results?.[0];

      return NextResponse.json({
        place: {
          placeId: first?.place_id ?? `gps-${lat.toFixed(4)}-${lng.toFixed(4)}`,
          name: "Vị trí hiện tại",
          address: first?.formatted_address ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          location: { lat, lng },
        },
      });
    }

    if (env.isLiveTomTomApiEnabled) {
      const url = `https://api.tomtom.com/search/2/reverseGeocode/${lat},${lng}.json?key=${encodeURIComponent(env.tomtomApiKey)}&language=vi-VN`;
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const json = (await response.json()) as TomTomReverseGeocodeResponse;
      const address = json.addresses?.[0]?.address?.freeformAddress;

      return NextResponse.json({
        place: {
          placeId: `gps-${lat.toFixed(4)}-${lng.toFixed(4)}`,
          name: "Vị trí hiện tại",
          address: address ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          location: { lat, lng },
        },
      });
    }
  } catch {
    // Fallback below
  }

  return NextResponse.json({
    place: {
      placeId: `gps-${lat.toFixed(4)}-${lng.toFixed(4)}`,
      name: "Vị trí hiện tại của bạn",
      address: `${lat.toFixed(5)}, ${lng.toFixed(5)} (Việt Nam)`,
      location: { lat, lng },
    },
  });
}
