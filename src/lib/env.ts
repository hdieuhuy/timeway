import { z } from "zod";

const clientEnvSchema = z.object({
  NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY: z.string().trim().optional().default(""),
  NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID: z.string().trim().optional().default(""),
  NEXT_PUBLIC_TOMTOM_API_KEY: z.string().trim().optional().default(""),
});

const serverEnvSchema = z.object({
  GOOGLE_MAPS_SERVER_API_KEY: z.string().trim().optional().default(""),
  TOMTOM_API_KEY: z.string().trim().optional().default(""),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

export interface ClientEnv {
  googleMapsJsKey: string;
  googleMapsMapId: string;
  tomtomApiKey: string;
  isGoogleMapsEnabled: boolean;
  isTomTomEnabled: boolean;
}

export interface ServerEnv {
  googleMapsServerApiKey: string;
  tomtomApiKey: string;
  nodeEnv: "development" | "production" | "test";
  isLiveGoogleApiEnabled: boolean;
  isLiveTomTomApiEnabled: boolean;
}

export function getClientEnv(): ClientEnv {
  const parsed = clientEnvSchema.safeParse({
    NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY: process.env.NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY,
    NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID,
    NEXT_PUBLIC_TOMTOM_API_KEY: process.env.NEXT_PUBLIC_TOMTOM_API_KEY,
  });

  const data = parsed.success
    ? parsed.data
    : {
        NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY: "",
        NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID: "",
        NEXT_PUBLIC_TOMTOM_API_KEY: "",
      };

  return {
    googleMapsJsKey: data.NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY,
    googleMapsMapId: data.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID,
    tomtomApiKey: data.NEXT_PUBLIC_TOMTOM_API_KEY,
    isGoogleMapsEnabled: data.NEXT_PUBLIC_GOOGLE_MAPS_JS_KEY.length > 0,
    isTomTomEnabled: data.NEXT_PUBLIC_TOMTOM_API_KEY.length > 0,
  };
}

export function getServerEnv(): ServerEnv {
  const parsed = serverEnvSchema.safeParse({
    GOOGLE_MAPS_SERVER_API_KEY: process.env.GOOGLE_MAPS_SERVER_API_KEY,
    TOMTOM_API_KEY: process.env.TOMTOM_API_KEY,
    NODE_ENV: process.env.NODE_ENV,
  });

  const data = parsed.success
    ? parsed.data
    : {
        GOOGLE_MAPS_SERVER_API_KEY: "",
        TOMTOM_API_KEY: "",
        NODE_ENV: "development" as const,
      };

  return {
    googleMapsServerApiKey: data.GOOGLE_MAPS_SERVER_API_KEY,
    tomtomApiKey: data.TOMTOM_API_KEY,
    nodeEnv: data.NODE_ENV,
    isLiveGoogleApiEnabled: data.GOOGLE_MAPS_SERVER_API_KEY.length > 0,
    isLiveTomTomApiEnabled: data.TOMTOM_API_KEY.length > 0,
  };
}
