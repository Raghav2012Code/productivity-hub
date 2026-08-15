/* Productivity Hub service worker — offline support. */
const CACHE_NAME = "productivity-hub-v2";

// The app shell: the static entry document and core assets. Next.js
// fingerprinted build assets are cached at runtime with a cache-first
// strategy, so this list only needs the shell entry points.
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
];

// Runtime cache for fingerprinted build assets (JS/CSS chunks) and fonts.
const RUNTIME_CACHE_NAME = "productivity-hub-runtime-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)),
  );
  // Activate the new worker immediately so a released version goes live
  // without waiting for the next navigation/refresh.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key !== CACHE_NAME && key !== RUNTIME_CACHE_NAME,
            )
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  // Take control of open pages so the new worker handles them on reload.
  self.clients.claim();
});

// Cache-first for same-origin static assets (fingerprinted JS/CSS, fonts,
// images) and the app shell entry points. Never caches opaque cross-origin
// responses or non-GET requests.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigations: network-first, falling back to the cached shell so the
  // app loads offline. IndexedDB data lives on-device and remains
  // accessible regardless of network state.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(() =>
          caches.match("/").then((cached) => cached || caches.match(request)),
        ),
    );
    return;
  }

  // Static assets: cache-first, then network with runtime caching.
  const isStatic =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".ico") ||
    url.pathname.endsWith(".woff2") ||
    url.pathname.endsWith(".webmanifest") ||
    url.pathname === "/manifest.webmanifest";

  if (isStatic) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches
                .open(RUNTIME_CACHE_NAME)
                .then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

// Notification click: focus or open the app, then close the notification.
// The `data.url` field is set by the app when the notification is shown.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client && client.url !== new URL(url, self.location.origin).href) {
            client.navigate(url);
          }
          return;
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
