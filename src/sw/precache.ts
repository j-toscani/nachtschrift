// Pure helpers for the service worker, kept free of worker globals so they can
// be unit tested.

export const CACHE_PREFIX = "nachtschrift-shell-";
export const RUNTIME_CACHE_PREFIX = "nachtschrift-runtime-";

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

/**
 * The cache for large files fetched on first use (ONNX Runtime). Named after
 * their versioned path, so an update starts with a fresh cache.
 */
export function runtimeCacheName(ortPath: string): string {
  return `${RUNTIME_CACHE_PREFIX}${ortPath}`;
}

/** Caches from older versions of the app that can be deleted. */
export function staleCaches(
  cacheNames: readonly string[],
  currentVersion: string,
  currentOrtPath: string,
): string[] {
  const current = [cacheName(currentVersion), runtimeCacheName(currentOrtPath)];
  return cacheNames.filter(
    (name) =>
      (name.startsWith(CACHE_PREFIX) ||
        name.startsWith(RUNTIME_CACHE_PREFIX)) &&
      !current.includes(name),
  );
}

export type Route = "app-shell" | "cache-first" | "runtime" | "network";

/**
 * Decides how a request is answered:
 * - page navigations get the cached app shell, so the app opens offline and
 *   client-side routes work,
 * - ONNX Runtime files are cached on first use ("runtime"),
 * - model files go to the network: transformers.js caches them itself,
 * - other same-origin GET requests are served from the cache first,
 * - everything else (other origins, non-GET) goes to the network untouched.
 */
export function routeRequest(
  request: { method: string; mode: string; url: string },
  origin: string,
): Route {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== origin) return "network";
  if (request.mode === "navigate") return "app-shell";
  if (url.pathname.startsWith("/ort/")) return "runtime";
  if (url.pathname.startsWith("/models/")) return "network";
  return "cache-first";
}
