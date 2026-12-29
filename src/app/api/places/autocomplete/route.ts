import { NextResponse, type NextRequest } from "next/server";
import { DEMO_VN_PLACES } from "@/constants/vietnam-map";
import { placeAutocompleteRequestSchema } from "@/features/routing/schemas/routes-api.schema";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";

interface GoogleAutocompleteResponse {
  suggestions?: Array<{
    placePrediction?: {
      placeId?: string;
      text?: { text?: string };
      structuredFormat?: {
        mainText?: { text?: string };
        secondaryText?: { text?: string };
      };
    };
  }>;
}

interface TomTomSearchResponse {
  results?: Array<{
    id?: string;
    poi?: { name?: string };
    address?: { freeformAddress?: string; municipality?: string };
    position?: { lat: number; lon: number };
  }>;
}

function normalizeVietnamese(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const rate = checkRateLimit(`places-ac:${ip}`, 80, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: { code: "RATE_LIMITED", message: "Vui lòng gõ chậm lại một chút." } },
      { status: 429 },
    );
  }

  try {
    const rawBody: unknown = await request.json();
    const parsed = placeAutocompleteRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ predictions: [] }, { status: 200 });
    }

    const env = getServerEnv();

    // 1) Google Places API (New) if configured
    if (env.isLiveGoogleApiEnabled) {
      const body: Record<string, unknown> = {
        input: parsed.data.input,
        sessionToken: parsed.data.sessionToken,
        includedRegionCodes: ["vn"],
        languageCode: "vi",
      };

      if (parsed.data.locationBias) {
        body.locationBias = {
          circle: {
            center: {
              latitude: parsed.data.locationBias.lat,
              longitude: parsed.data.locationBias.lng,
            },
            radius: 30000,
          },
        };
      }

      const response = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": env.googleMapsServerApiKey,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });

      const json = (await response.json()) as GoogleAutocompleteResponse;
      const predictions = (json.suggestions ?? [])
        .map((item) => item.placePrediction)
        .filter((pred): pred is NonNullable<typeof pred> => Boolean(pred?.placeId))
        .map((pred) => ({
          placeId: pred.placeId!,
          mainText: pred.structuredFormat?.mainText?.text ?? pred.text?.text ?? "",
          secondaryText: pred.structuredFormat?.secondaryText?.text ?? "",
        }));

      return NextResponse.json({ mode: "LIVE_GOOGLE", predictions });
    }

    // 2) TomTom Fuzzy Search API (Vietnam) if configured
    if (env.isLiveTomTomApiEnabled) {
      const params = new URLSearchParams({
        key: env.tomtomApiKey,
        countrySet: "VN",
        language: "vi-VN",
        limit: "6",
        typeahead: "true",
      });
      if (parsed.data.locationBias) {
        params.set("lat", String(parsed.data.locationBias.lat));
        params.set("lon", String(parsed.data.locationBias.lng));
      }

      const url = `https://api.tomtom.com/search/2/search/${encodeURIComponent(parsed.data.input)}.json?${params.toString()}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      const json = (await response.json()) as TomTomSearchResponse;

      const predictions = (json.results ?? [])
        .filter((item) => Boolean(item.position))
        .map((item, idx) => ({
          placeId: item.id ?? `tt-${idx}-${Date.now()}`,
          mainText: item.poi?.name ?? item.address?.freeformAddress ?? parsed.data.input,
          secondaryText: item.address?.freeformAddress ?? item.address?.municipality ?? "Việt Nam",
          location: {
            lat: item.position!.lat,
            lng: item.position!.lon,
          },
        }));

      return NextResponse.json({ mode: "LIVE_TOMTOM", predictions });
    }

    // 3) Fallback Demo VN places
    const needle = normalizeVietnamese(parsed.data.input);
    const matches = DEMO_VN_PLACES.filter((place) => {
      const haystack = normalizeVietnamese(`${place.name} ${place.address}`);
      return haystack.includes(needle);
    }).slice(0, 6);

    return NextResponse.json({
      mode: "DEMO_MOCK",
      predictions: matches.map((place) => ({
        placeId: place.placeId,
        mainText: place.name,
        secondaryText: place.address,
        location: place.location,
      })),
    });
  } catch (error) {
    logger.error("API:/api/places/autocomplete", "Autocomplete failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ mode: "DEMO_MOCK", predictions: [] }, { status: 200 });
  }
}
