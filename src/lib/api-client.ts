import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from "axios";
import { AppError } from "@/lib/app-error";

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retryCount?: number;
}

interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}

const MAX_RETRIES = 2;

export const apiClient: AxiosInstance = axios.create({
  baseURL: "/api",
  timeout: 12000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const config = error.config as RetryableConfig | undefined;
    const status = error.response?.status;
    const isNetworkOr5xx = !status || status >= 500;

    if (config && isNetworkOr5xx && (config._retryCount ?? 0) < MAX_RETRIES) {
      config._retryCount = (config._retryCount ?? 0) + 1;
      await new Promise((resolve) => setTimeout(resolve, 350 * config._retryCount!));
      return apiClient.request(config);
    }

    const serverMsg = error.response?.data?.error?.message;
    if (status === 429) {
      throw new AppError({
        code: "RATE_LIMITED",
        message: serverMsg ?? "Rate limit exceeded",
        userMessage: "Bạn thao tác hơi nhanh, vui lòng đợi vài giây rồi thử lại.",
        statusCode: 429,
      });
    }

    if (status === 400) {
      throw new AppError({
        code: "VALIDATION_ERROR",
        message: serverMsg ?? "Invalid request payload",
        userMessage: serverMsg ?? "Dữ liệu tìm kiếm chưa hợp lệ. Vui lòng kiểm tra lại.",
        statusCode: 400,
      });
    }

    throw new AppError({
      code: "NETWORK_ERROR",
      message: error.message,
      userMessage: serverMsg ?? "Không thể kết nối máy chủ định tuyến. Vui lòng thử lại.",
      statusCode: status ?? 503,
    });
  },
);
