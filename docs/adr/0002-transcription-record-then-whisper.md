# ADR 0002 – Transcription: record first, then Whisper in the browser

- Status: Accepted
- Date: 2026-12-20

## Context

Options for speech-to-text:

1. **Web Speech API (`SpeechRecognition`)** – live transcription. In Chrome it
   uses a Google server by default (no offline, audio leaves the device).
   On-device recognition (`processLocally`) is experimental and unverified on
   Android. It returns text only; keeping the audio requires a parallel
   `MediaRecorder`, and recognition may stop on pauses, so transcript and audio
   can diverge.
2. **Record with `MediaRecorder`, then transcribe with Whisper in the browser**
   (transformers.js, WebGPU with WASM fallback).

## Decision

Option 2. Audio is the source of truth; the transcript is derived from it.

Flow: `getUserMedia` → `MediaRecorder` → store audio blob in IndexedDB →
decode and resample to 16 kHz mono PCM (`AudioContext` /
`OfflineAudioContext`) → Whisper in a Web Worker → store transcript.

A **multilingual** Whisper model is required (German); English-only `.en`
variants are not suitable.

**Model:** `onnx-community/whisper-small`, `q8` quantization (~250 MB, roughly
10 % word error rate on German), pinned to a fixed commit revision.
Comparison considered: `tiny` (~41 MB, ~29 % WER), `base` (~77 MB, ~19 % WER),
`large-v3-turbo-german` (~564 MB, ~3 % WER, needs WebGPU with `shader-f16`).

**Self-hosted assets:** the model files are downloaded from Hugging Face
**at Docker build time** and served by our nginx (`env.remoteHost` /
`env.localModelPath` point to our origin). The ONNX Runtime WASM files, which
transformers.js loads from `cdn.jsdelivr.net` by default, are also served by us
(`env.backends.onnx.wasm.wasmPaths`). At runtime the app talks to no third
party for transcription. A runtime nginx proxy cache in front of Hugging Face
was rejected: Hugging Face redirects to signed, `no-store` CDN URLs, which makes
proxy caching fragile.

**Runtime:** one transcription pipeline per Web Worker, created once and
reused; WebGPU when available, WASM otherwise.

## Consequences

- Fully offline and private after the one-time model download.
- Nothing is lost if transcription fails; entries can be re-transcribed later or
  with a better model.
- One-time model download (tens to hundreds of MB depending on model size) and
  slower-than-realtime transcription on phones – acceptable for a dream journal.
- Transcription speed on the target phone is unknown (no published browser
  benchmarks for Android); the UI shows progress. Measure on the real device.
- The Docker image grows by the model size (~250 MB).
- Possible later improvement: a German fine-tune such as
  `primeline/whisper-tiny-german-1224` (~6 % WER), which would first need to be
  quantized to ONNX by us.
