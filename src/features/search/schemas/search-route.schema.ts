import { z } from "zod";

export const placeSelectionSchema = z.object({
  placeId: z.string().min(1),
  name: z.string().min(1),
  address: z.string(),
  location: z.object({
    lat: z.number(),
    lng: z.number(),
  }),
});

export const searchRouteFormSchema = z.object({
  origin: placeSelectionSchema.nullable(),
  destination: placeSelectionSchema.nullable(),
  travelMode: z.enum(["TWO_WHEELER", "DRIVE"]),
  alleyPreference: z.enum(["MAIN_ROADS", "BALANCED", "ALLEY_BYPASS"]),
  peakHourMode: z.enum(["AUTO", "BEST_GUESS", "PESSIMISTIC"]),
  avoidTolls: z.boolean(),
});

export type SearchRouteFormValues = z.infer<typeof searchRouteFormSchema>;
