/// <reference lib="webworker" />
// Service worker: precaches the app shell so the app opens offline.
// Built separately by scripts/build.ts, which injects the constants below.

import {
  cacheName,
  precacheUrls,
  routeRequest,
  runtimeCacheName,
  staleCaches,
} from "./precache.ts";

declare const self: ServiceWorkerGlobalScope;
declare const __PRECACHE_FILES__: string[];
declare const __CACHE_VERSION__: string;
declare const __ORT_PATH__: string;

const CACHE = cacheName(__CACHE_VERSION__);
const RUNTIME_CACHE = runtimeCacheName(__ORT_PATH__);

// No skipWaiting(): a new version waits until every window of the app is
// closed and becomes active on the next start, so a running app never mixes
// files of two versions.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(precacheUrls(__PRECACHE_FILES__))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const outdated = staleCaches(
        await caches.keys(),
        __CACHE_VERSION__,
        __ORT_PATH__,
      );
      await Promise.all(outdated.map((name) => caches.delete(name)));
      // Take control of the page that installed us, so the first visit already
      // works offline after this point.
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const route = routeRequest(event.request, self.location.origin);
  if (route === "network") return;
  if (route === "runtime") {
    event.respondWith(fromRuntimeCache(event.request));
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(
        route === "app-shell" ? "/" : event.request,
      );
      return cached ?? fetch(event.request);
    })(),
  );
});

/** Cache-first, storing the response on the first successful fetch. */
async function fromRuntimeCache(request: Request): Promise<Response> {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
