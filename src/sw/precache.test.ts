import { describe, expect, test } from "bun:test";
import {
  cacheName,
  precacheUrls,
  routeRequest,
  runtimeCacheName,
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
  test("returns only our caches of other versions", () => {
    expect(
      staleCaches(
        [
          cacheName("old"),
          cacheName("new"),
          runtimeCacheName("/ort/1.0/"),
          runtimeCacheName("/ort/2.0/"),
          "transformers-cache",
        ],
        "new",
        "/ort/2.0/",
      ),
    ).toEqual([cacheName("old"), runtimeCacheName("/ort/1.0/")]);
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

  test("caches runtime files on use and leaves model files to transformers.js", () => {
    const get = (path: string) =>
      routeRequest(
        { method: "GET", mode: "cors", url: `${origin}${path}` },
        origin,
      );
    expect(get("/ort/1.31.0/ort-wasm-simd-threaded.asyncify.wasm")).toBe(
      "runtime",
    );
    expect(get("/models/onnx-community/whisper-small/abc/config.json")).toBe(
      "network",
    );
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
