// Audio preparation for Whisper: 16 kHz mono PCM.

export const WHISPER_SAMPLE_RATE = 16_000;

/** Averages all channels into one. */
export function mixToMono(channels: readonly Float32Array[]): Float32Array {
  const [first] = channels;
  if (!first) return new Float32Array(0);
  if (channels.length === 1) return first;

  const mono = new Float32Array(first.length);
  for (const channel of channels) {
    for (let i = 0; i < mono.length; i++) mono[i] += channel[i] ?? 0;
  }
  for (let i = 0; i < mono.length; i++) mono[i] /= channels.length;
  return mono;
}

/**
 * Decodes a recording and resamples it to 16 kHz mono. `decodeAudioData`
 * resamples to the sample rate of its context, so an OfflineAudioContext at
 * 16 kHz does the resampling. Runs on the main thread: Web Audio is not
 * available in workers.
 */
export async function decodeForWhisper(blob: Blob): Promise<Float32Array> {
  const context = new OfflineAudioContext(1, 1, WHISPER_SAMPLE_RATE);
  const buffer = await context.decodeAudioData(await blob.arrayBuffer());
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  return mixToMono(channels);
}
