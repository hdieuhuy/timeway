"use client";

import * as React from "react";
import { MotionConfig } from "framer-motion";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { QueryProvider } from "@/providers/query-provider";
import { ThemeProvider } from "@/providers/theme-provider";

export function AppProviders({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <ErrorBoundary fallbackTitle="Ứng dụng TimeWay gặp lỗi không mong muốn">
      <QueryProvider>
        <ThemeProvider>
          <MotionConfig reducedMotion="user">{children}</MotionConfig>
        </ThemeProvider>
      </QueryProvider>
    </ErrorBoundary>
  );
}
