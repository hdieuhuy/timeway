export type AppErrorCode =
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "GOOGLE_API_ERROR"
  | "NETWORK_ERROR"
  | "NOT_FOUND"
  | "UNKNOWN_ERROR";

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly statusCode: number;
  public readonly userMessage: string;
  public readonly details?: unknown;

  constructor(options: {
    code: AppErrorCode;
    message: string;
    userMessage: string;
    statusCode?: number;
    details?: unknown;
  }) {
    super(options.message);
    this.name = "AppError";
    this.code = options.code;
    this.statusCode = options.statusCode ?? 500;
    this.userMessage = options.userMessage;
    this.details = options.details;
  }
}

export function getFriendlyErrorMessage(error: unknown): string {
  if (error instanceof AppError) {
    return error.userMessage;
  }
  if (error instanceof Error) {
    return error.message || "Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.";
  }
  return "Đã xảy ra lỗi kết nối. Vui lòng kiểm tra mạng và thử lại.";
}
