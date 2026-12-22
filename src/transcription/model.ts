// The Whisper model, pinned to one commit. The Docker build downloads exactly
// these files (scripts/download-model.ts) and nginx serves them from our own
// origin, so transcription never talks to a third party.

export const WHISPER_MODEL = {
  id: "onnx-community/whisper-small",
  revision: "36050c46d777d46dc4b5f43f6d90574fc38f8732",
  dtype: "q8",
  files: [
    "config.json",
    "generation_config.json",
    "preprocessor_config.json",
    "tokenizer.json",
    "tokenizer_config.json",
    "onnx/encoder_model_quantized.onnx",
    "onnx/decoder_model_merged_quantized.onnx",
  ],
  /** Download size of all files, shown before the first download. */
  sizeBytes: 251_000_000,
} as const;

/** Where our nginx serves the model files. */
export const MODELS_PATH = "/models/";

/**
 * transformers.js builds file URLs as remoteHost + this template + file. The
 * commit is part of the template instead of being passed as `revision`: not
 * every loader inside transformers.js forwards that option, and with the
 * default revision the cache key is simply the file URL.
 */
export const MODEL_PATH_TEMPLATE = `{model}/${WHISPER_MODEL.revision}/`;

export function modelFileUrl(origin: string, file: string): string {
  return `${origin}${MODELS_PATH}${WHISPER_MODEL.id}/${WHISPER_MODEL.revision}/${file}`;
}

/** All cached model files, of any revision. */
export function modelUrls(
  cachedUrls: readonly string[],
  origin: string,
): string[] {
  return cachedUrls.filter((url) => url.startsWith(`${origin}${MODELS_PATH}`));
}

/**
 * Cached model files of other revisions: after a model update they are no
 * longer used and would otherwise keep hundreds of MB on the device.
 */
export function staleModelUrls(
  cachedUrls: readonly string[],
  origin: string,
): string[] {
  const modelsRoot = `${origin}${MODELS_PATH}`;
  const current = `${modelsRoot}${WHISPER_MODEL.id}/${WHISPER_MODEL.revision}/`;
  return cachedUrls.filter(
    (url) => url.startsWith(modelsRoot) && !url.startsWith(current),
  );
}
