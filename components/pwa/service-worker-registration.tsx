"use client";

import { useEffect } from "react";

/**
 * Registers the service worker for offline support. Purely opportunistic:
 * registration failures (dev mode, unsupported browsers, private mode)
 * are ignored so the app works identically without PWA support.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    if (process.env.NODE_ENV === "development") {
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is best-effort; ignore registration failures.
    });
  }, []);

  return null;
}
