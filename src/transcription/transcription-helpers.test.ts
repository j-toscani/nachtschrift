import { describe, expect, test } from "bun:test";
import { mixToMono } from "./audio.ts";
import {
  modelFileUrl,
  modelUrls,
  staleModelUrls,
  WHISPER_MODEL,
} from "./model.ts";
import { windowCount } from "./windows.ts";

describe("mixToMono", () => {
  test("averages the channels", () => {
    const mono = mixToMono([
      new Float32Array([1, 0.5, 0]),
      new Float32Array([0, 0.5, -1]),
    ]);
    expect([...mono]).toEqual([0.5, 0.5, -0.5]);
  });

  test("returns a single channel unchanged and handles no channels", () => {
    const channel = new Float32Array([0.25]);
    expect(mixToMono([channel])).toBe(channel);
    expect(mixToMono([]).length).toBe(0);
  });
});

describe("windowCount", () => {
  // The chunking loop of the transformers.js Whisper pipeline, as reference.
  function pipelineWindows(samples: number, rate: number): number {
    const window = rate * 30;
    const jump = window - 2 * rate * 5;
    let windows = 0;
    for (let offset = 0; ; offset += jump) {
      windows++;
      if (offset + window >= samples) return windows;
    }
  }

  test("one window up to 30 s", () => {
    expect(windowCount(1, 16_000)).toBe(1);
    expect(windowCount(30 * 16_000, 16_000)).toBe(1);
  });

  test("matches the pipeline's chunking for many lengths", () => {
    const rate = 100; // small rate keeps the test fast, same arithmetic
    for (let samples = 1; samples <= 20 * 60 * rate; samples += 7) {
      expect(windowCount(samples, rate)).toBe(pipelineWindows(samples, rate));
    }
  });
});

describe("model files", () => {
  const origin = "https://nachtschrift.example";

  test("are served from our origin under the pinned revision", () => {
    expect(modelFileUrl(origin, "config.json")).toBe(
      `${origin}/models/onnx-community/whisper-small/${WHISPER_MODEL.revision}/config.json`,
    );
  });

  test("of other revisions are stale, everything else is kept", () => {
    const current = modelFileUrl(origin, "onnx/encoder_model_quantized.onnx");
    const old = `${origin}/models/onnx-community/whisper-small/0ld/config.json`;
    const unrelated = `${origin}/ort/1.0/ort.wasm`;

    expect(staleModelUrls([current, old, unrelated], origin)).toEqual([old]);
    expect(modelUrls([current, old, unrelated], origin)).toEqual([
      current,
      old,
    ]);
  });
});
