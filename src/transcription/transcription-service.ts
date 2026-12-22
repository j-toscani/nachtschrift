// Wires the Whisper worker, the model download and the transcription queue
// together for the UI. The app owns one instance.

import type { DreamEntry, JournalDb } from "../storage/db.ts";
import { getAudio, setTranscriptionStatus } from "../storage/journal.ts";
import { decodeForWhisper, WHISPER_SAMPLE_RATE } from "./audio.ts";
import { modelFileUrl, WHISPER_MODEL } from "./model.ts";
import { TranscriptionQueue } from "./queue.ts";
import { WhisperClient } from "./whisper-client.ts";

declare const __WHISPER_WORKER__: string | undefined;

/** transformers.js keeps downloaded model files in this Cache Storage cache. */
const MODEL_CACHE = "transformers-cache";

export type ModelState =
  | { name: "unsupported" }
  | { name: "checking" }
  | { name: "missing"; storage: StorageEstimate | undefined }
  | { name: "loading"; loaded: number; total: number; firstDownload: boolean }
  | { name: "ready" }
  | { name: "error"; firstDownload: boolean };

export interface TranscriptionListener {
  onModelState(state: ModelState): void;
  onEntryChange(entry: DreamEntry): void;
  onProgress(entryId: string, fraction: number | undefined): void;
}

function workerUrl(): string | undefined {
  // Only defined in production builds (scripts/build.ts); `bun run dev`
  // cannot bundle the worker.
  return typeof __WHISPER_WORKER__ === "string"
    ? __WHISPER_WORKER__
    : undefined;
}

export class TranscriptionService {
  #db: JournalDb;
  #listener: TranscriptionListener;
  #client: WhisperClient | undefined;
  #queue: TranscriptionQueue;
  #state: ModelState = { name: "checking" };

  constructor(db: JournalDb, listener: TranscriptionListener) {
    this.#db = db;
    this.#listener = listener;
    this.#queue = new TranscriptionQueue({
      db,
      transcribe: (id, onProgress) => this.#transcribe(id, onProgress),
      onEntryChange: (entry) => listener.onEntryChange(entry),
      onProgress: (id, fraction) => listener.onProgress(id, fraction),
    });
  }

  get state(): ModelState {
    return this.#state;
  }

  /**
   * If the model was downloaded before, loads it and transcribes everything
   * still pending. Never downloads on its own.
   */
  async start(): Promise<void> {
    const url = workerUrl();
    if (!url || typeof WebAssembly === "undefined") {
      this.#setState({ name: "unsupported" });
      return;
    }
    this.#client = new WhisperClient(url);

    if (!(await isModelCached())) {
      this.#setState({ name: "missing", storage: await estimateStorage() });
      return;
    }
    await this.#load(false);
  }

  /** The user agreed to the one-time download. */
  download(): Promise<void> {
    return this.#load(true);
  }

  /** Queues an entry (new recording, retry or re-transcription). */
  async transcribe(entryId: string): Promise<void> {
    const pending = await setTranscriptionStatus(this.#db, entryId, "pending");
    if (!pending) return;
    this.#listener.onEntryChange(pending);
    if (this.#state.name === "ready") this.#queue.enqueue(entryId);
  }

  async #load(firstDownload: boolean) {
    const client = this.#client;
    if (!client) return;
    this.#setState({ name: "loading", loaded: 0, total: 0, firstDownload });
    try {
      await client.load((loaded, total) =>
        this.#setState({ name: "loading", loaded, total, firstDownload }),
      );
    } catch (error) {
      console.error("Could not load the transcription model", error);
      this.#setState({ name: "error", firstDownload });
      return;
    }
    // Logged for measuring speed on real devices (chrome://inspect).
    console.info("Transcription model ready");
    this.#setState({ name: "ready" });
    await this.#enqueuePending();
  }

  async #enqueuePending() {
    const entries = await this.#db.getAllFromIndex("entries", "by-createdAt");
    for (const entry of entries) {
      if (entry.transcriptionStatus === "pending")
        this.#queue.enqueue(entry.id);
    }
  }

  async #transcribe(
    entryId: string,
    onProgress: (fraction: number) => void,
  ): Promise<string> {
    const client = this.#client;
    if (!client) throw new Error("Transcription is not available");
    const blob = await getAudio(this.#db, entryId);
    if (!blob) throw new Error(`Entry ${entryId} has no audio`);
    const samples = await decodeForWhisper(blob);
    const audioSeconds = samples.length / WHISPER_SAMPLE_RATE;
    const started = performance.now();
    const text = await client.transcribe(samples, onProgress);
    const seconds = (performance.now() - started) / 1000;
    console.info(
      `Transcribed ${audioSeconds.toFixed(1)} s of audio in ${seconds.toFixed(1)} s`,
    );
    return text;
  }

  #setState(state: ModelState) {
    this.#state = state;
    this.#listener.onModelState(state);
  }
}

async function isModelCached(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  const cache = await caches.open(MODEL_CACHE);
  const onnxFiles = WHISPER_MODEL.files.filter((file) =>
    file.endsWith(".onnx"),
  );
  const hits = await Promise.all(
    onnxFiles.map((file) => cache.match(modelFileUrl(location.origin, file))),
  );
  return hits.every((hit) => hit !== undefined);
}

async function estimateStorage(): Promise<StorageEstimate | undefined> {
  try {
    return await navigator.storage?.estimate();
  } catch {
    return undefined;
  }
}
