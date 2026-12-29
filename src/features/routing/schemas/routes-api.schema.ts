import { z } from "zod";

export const coordinateSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  placeId: z.string().optional(),
});

export const computeRoutesRequestSchema = z.object({
  origin: coordinateSchema,
  destination: coordinateSchema,
  travelMode: z.enum(["TWO_WHEELER", "DRIVE"]).default("TWO_WHEELER"),
  alleyPreference: z.enum(["MAIN_ROADS", "BALANCED", "ALLEY_BYPASS"]).default("BALANCED"),
  avoidTolls: z.boolean().default(false),
  avoidHighways: z.boolean().default(false),
  peakHourMode: z.enum(["AUTO", "BEST_GUESS", "PESSIMISTIC"]).default("AUTO"),
  departureTime: z.string().datetime().optional(),
});

export const placeAutocompleteRequestSchema = z.object({
  input: z.string().trim().min(1).max(120),
  sessionToken: z.string().trim().min(4).max(128),
  locationBias: coordinateSchema.optional(),
});

export const placeDetailsQuerySchema = z.object({
  placeId: z.string().trim().min(1).max(200),
});

export const reverseGeocodeQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export type ComputeRoutesRequest = z.infer<typeof computeRoutesRequestSchema>;
export type PlaceAutocompleteRequest = z.infer<typeof placeAutocompleteRequestSchema>;
