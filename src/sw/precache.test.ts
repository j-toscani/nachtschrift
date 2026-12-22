import { describe, expect, test } from "bun:test";
import {
  cacheName,
  precacheUrls,
  routeRequest,
  staleCaches,
} from "./precache.ts";

describe("precacheUrls", () => {
  test("caches index.html as the root URL and skips the service worker", () => {
    expect(
      precacheUrls([
        "sw.js",
        "index.html",
        "chunk-abc12345.js",
        "icons/icon-192.png",
      ]),
    ).toEqual(["/", "/chunk-abc12345.js", "/icons/icon-192.png"]);
  });
});

describe("staleCaches", () => {
  test("returns only app shell caches of other versions", () => {
    expect(
      staleCaches(
        [cacheName("old"), cacheName("new"), "transformers-cache"],
        "new",
      ),
    ).toEqual([cacheName("old")]);
  });
});

describe("routeRequest", () => {
  const origin = "https://nachtschrift.example";

  test("serves page navigations with the app shell", () => {
    expect(
      routeRequest(
        { method: "GET", mode: "navigate", url: `${origin}/dreams/42` },
        origin,
      ),
    ).toBe("app-shell");
  });

  test("serves same-origin assets from the cache first", () => {
    expect(
      routeRequest(
        { method: "GET", mode: "cors", url: `${origin}/chunk-abc12345.js` },
        origin,
      ),
    ).toBe("cache-first");
  });

  test("leaves other origins and non-GET requests to the network", () => {
    expect(
      routeRequest(
        { method: "GET", mode: "cors", url: "https://api.openai.com/v1/x" },
        origin,
      ),
    ).toBe("network");
    expect(
      routeRequest(
        { method: "POST", mode: "cors", url: `${origin}/x` },
        origin,
      ),
    ).toBe("network");
  });
});
