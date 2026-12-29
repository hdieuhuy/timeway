import * as React from "react";
import { cn } from "@/lib/cn";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>): React.ReactElement {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200/80 bg-white/95 text-slate-900 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/90 dark:text-slate-100",
        className,
      )}
      {...props}
    />
  );
}
