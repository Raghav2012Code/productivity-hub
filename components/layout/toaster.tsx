"use client";

import { Toaster as SonnerToaster } from "sonner";
import { useTheme } from "@/lib/theme";

/**
 * Theme-aware Sonner toaster. Reads the app's resolved theme and maps the
 * design tokens onto Sonner's CSS variables so toasts match the rest of the
 * UI in both light and dark mode.
 */
export function Toaster() {
  const { resolvedTheme } = useTheme();

  return (
    <SonnerToaster
      theme={resolvedTheme}
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            "!rounded-xl !border !border-border !bg-background !text-foreground !shadow-lg",
          title: "!text-sm !font-medium",
          description: "!text-sm !text-muted-foreground",
        },
        style: {
          "--width": "360px",
        } as React.CSSProperties,
      }}
      richColors
    />
  );
}
