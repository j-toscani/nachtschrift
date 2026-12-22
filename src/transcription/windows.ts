// Whisper reads at most 30 s at a time. transformers.js splits longer audio
// into overlapping windows and decodes them one after another; counting the
// finished windows is our progress indicator.

export const CHUNK_LENGTH_S = 30;
export const STRIDE_LENGTH_S = 5;

/**
 * Number of windows the transformers.js Whisper pipeline creates for audio of
 * `samples` length. Mirrors its chunking loop: windows of `chunk` seconds,
 * advancing by `chunk - 2 * stride` seconds, the last one reaching the end.
 */
export function windowCount(
  samples: number,
  sampleRate: number,
  chunkLengthS = CHUNK_LENGTH_S,
  strideLengthS = STRIDE_LENGTH_S,
): number {
  const window = sampleRate * chunkLengthS;
  const jump = window - 2 * sampleRate * strideLengthS;
  if (samples <= window) return 1;
  return 1 + Math.ceil((samples - window) / jump);
}
