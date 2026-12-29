"use client";

import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logger } from "@/lib/logger";

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    logger.error("ErrorBoundary", "Unhandled UI error", {
      message: error.message,
      componentStack: info.componentStack ?? "",
    });
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30"
        >
          <AlertTriangle className="h-8 w-8 text-rose-500" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {this.props.fallbackTitle ?? "Đã xảy ra sự cố hiển thị"}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Hệ thống đã ghi nhận lỗi. Bạn có thể tải lại khu vực này ngay.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={this.handleReset}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Thử lại
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
