// Pure helpers for the service worker, kept free of worker globals so they can
// be unit tested.

export const CACHE_PREFIX = "nachtschrift-shell-";

/** The service worker file itself is never precached. */
const SERVICE_WORKER_FILE = "sw.js";

export function cacheName(version: string): string {
  return `${CACHE_PREFIX}${version}`;
}

/**
 * Maps build output files (paths relative to dist/, using "/") to the URLs the
 * service worker precaches. index.html is cached as "/" because that is the URL
 * the app shell is requested under.
 */
export function precacheUrls(files: readonly string[]): string[] {
  return files
    .filter((file) => file !== SERVICE_WORKER_FILE)
    .map((file) => (file === "index.html" ? "/" : `/${file}`))
    .sort();
}

/** Caches from older versions of the app that can be deleted. */
export function staleCaches(
  cacheNames: readonly string[],
  currentVersion: string,
): string[] {
  const current = cacheName(currentVersion);
  return cacheNames.filter(
    (name) => name.startsWith(CACHE_PREFIX) && name !== current,
  );
}

export type Route = "app-shell" | "cache-first" | "network";

/**
 * Decides how a request is answered:
 * - page navigations get the cached app shell, so the app opens offline and
 *   client-side routes work,
 * - other same-origin GET requests are served from the cache first,
 * - everything else (other origins, non-GET) goes to the network untouched.
 */
export function routeRequest(
  request: { method: string; mode: string; url: string },
  origin: string,
): Route {
  if (request.method !== "GET" || new URL(request.url).origin !== origin) {
    return "network";
  }
  return request.mode === "navigate" ? "app-shell" : "cache-first";
}
