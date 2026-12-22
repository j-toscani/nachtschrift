// Production build: bundles the app into dist/ and generates the service worker
// with the list of files to precache.

import { cp, rm } from "node:fs/promises";
import { join } from "node:path";

const OUT_DIR = "dist";

function assertSuccess(result: Bun.BuildOutput, name: string): void {
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error(`${name} build failed`);
  }
}

await rm(OUT_DIR, { recursive: true, force: true });

// 1. The app, with hashed asset names.
assertSuccess(
  await Bun.build({
    entrypoints: ["./src/index.html"],
    outdir: OUT_DIR,
    minify: true,
    publicPath: "/",
    define: { __SERVICE_WORKER__: "true" },
  }),
  "App",
);

// 2. Static files that need stable URLs (e.g. icons referenced by the manifest).
await cp("public", OUT_DIR, { recursive: true });

// 3. The service worker. Its cache version is a hash over every precached
// file, so any change in the app produces a new sw.js and triggers an update.
const files = [...new Bun.Glob("**/*").scanSync({ cwd: OUT_DIR })]
  .map((file) => file.split("\\").join("/"))
  .sort();
const hasher = new Bun.CryptoHasher("sha256");
for (const file of files) {
  hasher.update(file);
  hasher.update(await Bun.file(join(OUT_DIR, file)).bytes());
}
const version = hasher.digest("hex").slice(0, 12);

assertSuccess(
  await Bun.build({
    entrypoints: ["./src/sw/sw.ts"],
    outdir: OUT_DIR,
    naming: "sw.js",
    minify: true,
    define: {
      __PRECACHE_FILES__: JSON.stringify(files),
      __CACHE_VERSION__: JSON.stringify(version),
    },
  }),
  "Service worker",
);

console.log(
  `Built ${files.length} files into ${OUT_DIR}/, cache version ${version}`,
);
