import { z } from "zod";

export const latLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const savedPlaceCategorySchema = z.enum(["HOME", "WORK", "FAVORITE"]);

export const savedPlaceSchema = z.object({
  id: z.string().min(1),
  placeId: z.string().min(1),
  label: z.string().min(1).max(60),
  name: z.string().min(1),
  address: z.string(),
  category: savedPlaceCategorySchema,
  location: latLngSchema,
  createdAt: z.string(),
});

export const recentRouteSchema = z.object({
  id: z.string().min(1),
  origin: z.object({
    placeId: z.string().min(1),
    name: z.string().min(1),
    address: z.string(),
    location: latLngSchema,
  }),
  destination: z.object({
    placeId: z.string().min(1),
    name: z.string().min(1),
    address: z.string(),
    location: latLngSchema,
  }),
  travelMode: z.enum(["TWO_WHEELER", "DRIVE"]),
  searchedAt: z.string(),
});

export const savedPlacesStorageSchema = z.object({
  favorites: z.array(savedPlaceSchema).max(30),
  recentRoutes: z.array(recentRouteSchema).max(20),
});

export type SavedPlaceCategory = z.infer<typeof savedPlaceCategorySchema>;
export type SavedPlace = z.infer<typeof savedPlaceSchema>;
export type RecentRoute = z.infer<typeof recentRouteSchema>;
export type SavedPlacesStorageData = z.infer<typeof savedPlacesStorageSchema>;
