// Main-thread side of the Whisper worker: a promise API over its messages.

import type { WorkerRequest, WorkerResponse } from "./messages.ts";

interface Job {
  resolve: (text: string) => void;
  reject: (error: Error) => void;
  onProgress: (fraction: number) => void;
}

export class WhisperClient {
  #worker: Worker;
  #jobs = new Map<number, Job>();
  #nextJobId = 1;
  #loading:
    | {
        resolve: () => void;
        reject: (error: Error) => void;
        onProgress: (loaded: number, total: number) => void;
      }
    | undefined;

  constructor(workerUrl: string) {
    this.#worker = new Worker(workerUrl, { type: "module" });
    this.#worker.addEventListener("message", (event) =>
      this.#onMessage(event.data as WorkerResponse),
    );
  }

  /** Downloads (first time) or reads (from cache) the model and prepares it. */
  load(onProgress: (loaded: number, total: number) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      this.#loading = { resolve, reject, onProgress };
      this.#post({ type: "load" });
    });
  }

  transcribe(
    audio: Float32Array,
    onProgress: (fraction: number) => void,
  ): Promise<string> {
    const jobId = this.#nextJobId++;
    return new Promise((resolve, reject) => {
      this.#jobs.set(jobId, { resolve, reject, onProgress });
      // Transfer the samples instead of copying them.
      this.#worker.postMessage(
        { type: "transcribe", jobId, audio } satisfies WorkerRequest,
        [audio.buffer],
      );
    });
  }

  #post(message: WorkerRequest) {
    this.#worker.postMessage(message);
  }

  #onMessage(message: WorkerResponse) {
    switch (message.type) {
      case "load-progress":
        this.#loading?.onProgress(message.loaded, message.total);
        return;
      case "loaded":
        this.#loading?.resolve();
        this.#loading = undefined;
        return;
      case "load-error":
        this.#loading?.reject(new Error(message.message));
        this.#loading = undefined;
        return;
      case "progress":
        this.#jobs.get(message.jobId)?.onProgress(message.fraction);
        return;
      case "result":
        this.#jobs.get(message.jobId)?.resolve(message.text);
        this.#jobs.delete(message.jobId);
        return;
      case "error":
        this.#jobs.get(message.jobId)?.reject(new Error(message.message));
        this.#jobs.delete(message.jobId);
        return;
    }
  }
}
