/// <reference lib="webworker" />
// Runs Whisper off the main thread. One pipeline is created on the first
// "load" and reused for every transcription. Built separately by
// scripts/build.ts, which injects the location of the ONNX Runtime files.

import {
  type AutomaticSpeechRecognitionPipeline,
  env,
  pipeline,
  WhisperTextStreamer,
} from "@huggingface/transformers";
import type { WorkerRequest, WorkerResponse } from "./messages.ts";
import {
  MODEL_PATH_TEMPLATE,
  MODELS_PATH,
  modelUrls,
  staleModelUrls,
  WHISPER_MODEL,
} from "./model.ts";
import { WHISPER_SAMPLE_RATE } from "./audio.ts";
import { CHUNK_LENGTH_S, STRIDE_LENGTH_S, windowCount } from "./windows.ts";

declare const self: DedicatedWorkerGlobalScope;
declare const __ORT_PATH__: string;

type WhisperTokenizer = ConstructorParameters<typeof WhisperTextStreamer>[0];

// Everything comes from our own origin: the model files as "remote" host
// (so transformers.js caches them in the browser), the ONNX Runtime files
// next to them. Our service worker caches the runtime files.
env.allowLocalModels = false;
env.remoteHost = `${self.location.origin}${MODELS_PATH}`;
env.remotePathTemplate = MODEL_PATH_TEMPLATE;
env.useWasmCache = false;
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.wasmPaths = {
    mjs: `${__ORT_PATH__}ort-wasm-simd-threaded.asyncify.mjs`,
    wasm: `${__ORT_PATH__}ort-wasm-simd-threaded.asyncify.wasm`,
  };
}

let transcriber: Promise<AutomaticSpeechRecognitionPipeline> | undefined;

function send(message: WorkerResponse) {
  self.postMessage(message);
}

async function createPipeline(): Promise<AutomaticSpeechRecognitionPipeline> {
  const created = await pipeline(
    "automatic-speech-recognition",
    WHISPER_MODEL.id,
    {
      dtype: WHISPER_MODEL.dtype,
      // Multi-threaded WASM, not WebGPU: with the q8 model it measured 2.4x
      // faster (see ADR 0002).
      device: "wasm",
      progress_callback: (info) => {
        if (info.status !== "progress_total") return;
        send({ type: "load-progress", loaded: info.loaded, total: info.total });
      },
    },
  );
  await removeStaleModels();
  return created;
}

/** Frees the space of model files from earlier revisions. */
async function removeStaleModels() {
  await removeCachedModels(staleModelUrls);
}

async function removeCachedModels(
  select: (urls: string[], origin: string) => string[],
) {
  const cache = await caches.open(env.cacheKey);
  const urls = (await cache.keys()).map((request) => request.url);
  const selected = select(urls, self.location.origin);
  await Promise.all(selected.map((url) => cache.delete(url)));
}

async function load() {
  transcriber ??= createPipeline();
  try {
    await transcriber;
  } catch (error) {
    transcriber = undefined;
    console.error("Could not load the Whisper model", error);
    // transformers.js caches every 200 response. If a server answered with
    // something else than the file (e.g. an HTML page), that answer would be
    // used forever: start the next attempt from scratch.
    await removeCachedModels(modelUrls);
    send({ type: "load-error", message: String(error) });
    return;
  }
  send({ type: "loaded" });
}

async function transcribe(jobId: number, audio: Float32Array) {
  try {
    if (!transcriber) throw new Error("Model is not loaded");
    const asr = await transcriber;
    const windows = windowCount(audio.length, WHISPER_SAMPLE_RATE);
    let finished = 0;
    const output = await asr(audio, {
      language: "german",
      task: "transcribe",
      chunk_length_s: CHUNK_LENGTH_S,
      stride_length_s: STRIDE_LENGTH_S,
      // generate() finalizes the streamer once per window: our progress.
      streamer: new WhisperTextStreamer(asr.tokenizer as WhisperTokenizer, {
        callback_function: () => undefined, // default would log every word
        on_finalize: () => {
          finished++;
          send({ type: "progress", jobId, fraction: finished / windows });
        },
      }),
    });
    send({ type: "result", jobId, text: output.text.trim() });
  } catch (error) {
    console.error("Transcription failed", error);
    send({ type: "error", jobId, message: String(error) });
  }
}

self.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  if (request.type === "load") {
    void load();
    return;
  }
  void transcribe(request.jobId, request.audio);
});
