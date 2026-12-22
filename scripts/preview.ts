// Serves the production build from dist/ like nginx does, to test the PWA
// locally: http://localhost:4173. Run `bun run build` first, and once
// `bun run models` for the Whisper model (stored in .models/).

import { existsSync } from "node:fs";
import { join, normalize } from "node:path";

const OUT_DIR = "dist";
const MODELS_DIR = ".models";
const port = Number(process.env.PORT ?? 4173);

// As in nginx: cross-origin isolation lets ONNX Runtime use several threads.
const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

const modelsAvailable = existsSync(join(MODELS_DIR, "models"));

Bun.serve({
  port,
  async fetch(request) {
    const path = normalize(decodeURIComponent(new URL(request.url).pathname));

    // Model files live outside dist/ (the Docker build adds them). Like nginx,
    // never answer them with index.html: transformers.js must see a 404.
    if (path.startsWith("/models/")) {
      const file = Bun.file(join(MODELS_DIR, path));
      if (await file.exists()) return new Response(file, { headers });
      return new Response("Not found", { status: 404, headers });
    }

    const file = Bun.file(join(OUT_DIR, path));
    if (path !== "/" && (await file.exists())) {
      return new Response(file, { headers });
    }
    if (path.startsWith("/ort/")) {
      return new Response("Not found", { status: 404, headers });
    }
    return new Response(Bun.file(join(OUT_DIR, "index.html")), { headers });
  },
});

console.log(`Preview: http://localhost:${port}`);
if (!modelsAvailable) {
  console.log("Whisper model missing: run `bun run models` to download it.");
}
