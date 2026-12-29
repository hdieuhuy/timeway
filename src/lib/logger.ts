type LogLevel = "info" | "warn" | "error";

interface LogPayload {
  level: LogLevel;
  scope: string;
  message: string;
  meta?: Record<string, unknown>;
  timestamp: string;
}

function writeLog(payload: LogPayload): void {
  const isProd = process.env.NODE_ENV === "production";
  if (isProd && payload.level === "info") {
    return;
  }

  const formatted = `[TimeWay:${payload.scope}] ${payload.message}`;
  if (payload.level === "error") {
    console.error(formatted, payload.meta ?? "");
    return;
  }
  if (payload.level === "warn") {
    console.warn(formatted, payload.meta ?? "");
    return;
  }
  if (!isProd) {
    console.info(formatted, payload.meta ?? "");
  }
}

export const logger = {
  info(scope: string, message: string, meta?: Record<string, unknown>): void {
    writeLog({ level: "info", scope, message, meta, timestamp: new Date().toISOString() });
  },
  warn(scope: string, message: string, meta?: Record<string, unknown>): void {
    writeLog({ level: "warn", scope, message, meta, timestamp: new Date().toISOString() });
  },
  error(scope: string, message: string, meta?: Record<string, unknown>): void {
    writeLog({ level: "error", scope, message, meta, timestamp: new Date().toISOString() });
  },
};
