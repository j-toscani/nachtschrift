// Production build: bundles the app and the Whisper worker into dist/, copies
// the ONNX Runtime files, and generates the service worker with the list of
// files to precache.

import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

const OUT_DIR = "dist";

function assertSuccess(result: Bun.BuildOutput, name: string): void {
  if (!result.success) {
    for (const log of result.logs) console.error(log);
    throw new Error(`${name} build failed`);
  }
}

await rm(OUT_DIR, { recursive: true, force: true });

// 1. ONNX Runtime (WebAssembly) for transformers.js, served from our origin
// under a versioned path. ~30 MB: not precached; the service worker caches it
// on first use.
const ortVersion = (
  (await Bun.file("node_modules/onnxruntime-web/package.json").json()) as {
    version: string;
  }
).version;
const ortPath = `/ort/${ortVersion}/`;
await mkdir(join(OUT_DIR, ortPath), { recursive: true });
for (const file of [
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
]) {
  await cp(
    join("node_modules/onnxruntime-web/dist", file),
    join(OUT_DIR, ortPath, file),
  );
}

// 2. The Whisper worker. Bun's HTML bundler does not follow
// `new Worker(new URL(...))`, so it is an entry point of its own.
const worker = await Bun.build({
  entrypoints: ["./src/transcription/whisper.worker.ts"],
  outdir: OUT_DIR,
  naming: "[name]-[hash].[ext]",
  minify: true,
  target: "browser",
  define: { __ORT_PATH__: JSON.stringify(ortPath) },
});
assertSuccess(worker, "Whisper worker");
const workerFile = worker.outputs.find(
  (output) => output.kind === "entry-point",
);
if (!workerFile) throw new Error("Whisper worker build produced no file");
const workerUrl = `/${workerFile.path.split(/[\\/]/).pop()}`;

// 3. The app, with hashed asset names.
assertSuccess(
  await Bun.build({
    entrypoints: ["./src/index.html"],
    outdir: OUT_DIR,
    minify: true,
    publicPath: "/",
    define: {
      __SERVICE_WORKER__: "true",
      __WHISPER_WORKER__: JSON.stringify(workerUrl),
    },
  }),
  "App",
);

// 4. Static files that need stable URLs (e.g. icons referenced by the manifest).
await cp("public", OUT_DIR, { recursive: true });

// 5. The service worker. Its cache version is a hash over every precached
// file, so any change in the app produces a new sw.js and triggers an update.
const files = [...new Bun.Glob("**/*").scanSync({ cwd: OUT_DIR })]
  .map((file) => file.split("\\").join("/"))
  .filter((file) => !file.startsWith("ort/"))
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
      __ORT_PATH__: JSON.stringify(ortPath),
    },
  }),
  "Service worker",
);

console.log(
  `Built ${files.length} files into ${OUT_DIR}/, cache version ${version}`,
);
