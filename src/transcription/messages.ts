// Messages between the app and the Whisper worker.

export type WorkerRequest =
  { type: "load" } | { type: "transcribe"; jobId: number; audio: Float32Array };

export type WorkerResponse =
  | { type: "load-progress"; loaded: number; total: number }
  | { type: "loaded" }
  | { type: "load-error"; message: string }
  | { type: "progress"; jobId: number; fraction: number }
  | { type: "result"; jobId: number; text: string }
  | { type: "error"; jobId: number; message: string };
