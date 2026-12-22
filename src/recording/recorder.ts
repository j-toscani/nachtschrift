import { pickMimeType } from "./recording.ts";

export interface RecordingResult {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

/**
 * Records audio from the microphone. One instance per recording: call
 * start(), then stop() to get the audio. Errors from getUserMedia and
 * MediaRecorder are passed on unchanged (see classifyRecordingError).
 */
export class AudioRecorder {
  #stream: MediaStream | undefined;
  #recorder: MediaRecorder | undefined;
  #chunks: Blob[] = [];
  #startedAt = 0;
  #failure: Error | undefined;

  static isSupported(): boolean {
    return (
      typeof MediaRecorder !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function"
    );
  }

  async start(): Promise<void> {
    if (!AudioRecorder.isSupported()) {
      throw new DOMException("Recording is not supported", "NotSupportedError");
    }
    this.#stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    try {
      const mimeType = pickMimeType((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const recorder = new MediaRecorder(
        this.#stream,
        mimeType ? { mimeType } : {},
      );
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size > 0) this.#chunks.push(event.data);
      });
      recorder.addEventListener("error", (event) => {
        this.#failure =
          event.error instanceof Error
            ? event.error
            : new DOMException("MediaRecorder failed", "UnknownError");
      });
      // Deliver data every second, so a long recording is not held in one
      // internal buffer until the end.
      recorder.start(1000);
      this.#recorder = recorder;
      this.#startedAt = performance.now();
    } catch (error) {
      this.#releaseMicrophone();
      throw error;
    }
  }

  /** Milliseconds since start(). */
  get elapsedMs(): number {
    return this.#startedAt ? performance.now() - this.#startedAt : 0;
  }

  async stop(): Promise<RecordingResult> {
    const recorder = this.#recorder;
    if (!recorder) throw new Error("Recording was not started");

    const durationMs = this.elapsedMs;
    // A recorder that already stopped on its own (e.g. after an error) fires
    // no further "stop" event, so only wait when it is still running.
    if (recorder.state !== "inactive") {
      const stopped = new Promise<void>((resolve) =>
        recorder.addEventListener("stop", () => resolve(), { once: true }),
      );
      recorder.stop();
      await stopped;
    }
    this.#releaseMicrophone();

    if (this.#failure) throw this.#failure;
    const mimeType = recorder.mimeType || this.#chunks[0]?.type || "audio/webm";
    const blob = new Blob(this.#chunks, { type: mimeType });
    if (blob.size === 0) {
      throw new DOMException("The recording is empty", "UnknownError");
    }
    return { blob, mimeType, durationMs };
  }

  /** Stops recording without keeping the audio, e.g. on unload. */
  cancel(): void {
    if (this.#recorder?.state !== "inactive") this.#recorder?.stop();
    this.#releaseMicrophone();
  }

  #releaseMicrophone(): void {
    for (const track of this.#stream?.getTracks() ?? []) track.stop();
    this.#stream = undefined;
  }
}
