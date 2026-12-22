// Serves the production build from dist/ like nginx does (SPA fallback), to
// test the PWA locally: http://localhost:4173. Run `bun run build` first.

import { join, normalize } from "node:path";

const OUT_DIR = "dist";
const port = Number(process.env.PORT ?? 4173);

Bun.serve({
  port,
  async fetch(request) {
    const path = normalize(decodeURIComponent(new URL(request.url).pathname));
    const file = Bun.file(join(OUT_DIR, path));
    if (path !== "/" && (await file.exists())) return new Response(file);
    return new Response(Bun.file(join(OUT_DIR, "index.html")));
  },
});

console.log(`Preview: http://localhost:${port}`);
