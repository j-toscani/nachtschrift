// Downloads the pinned Whisper model files from Hugging Face, so nginx can
// serve them from our origin. Runs in the Docker build; locally:
//   bun scripts/download-model.ts .models
// Files that already exist are skipped.

import { mkdir, rename } from "node:fs/promises";
import { dirname, join } from "node:path";
import { MODELS_PATH, WHISPER_MODEL } from "../src/transcription/model.ts";

const outDir = process.argv[2];
if (!outDir) {
  console.error("Usage: bun scripts/download-model.ts <output directory>");
  process.exit(1);
}

const { id, revision, files } = WHISPER_MODEL;
const targetDir = join(outDir, MODELS_PATH, id, revision);

for (const file of files) {
  const target = join(targetDir, file);
  if (await Bun.file(target).exists()) {
    console.log(`exists  ${file}`);
    continue;
  }
  const url = `https://huggingface.co/${id}/resolve/${revision}/${file}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);

  // Write to a temporary name first, so an aborted download is never mistaken
  // for a complete file on the next run.
  await mkdir(dirname(target), { recursive: true });
  const partial = `${target}.part`;
  const bytes = await Bun.write(partial, response);
  await rename(partial, target);
  console.log(`fetched ${file} (${Math.round(bytes / 1_000_000)} MB)`);
}
