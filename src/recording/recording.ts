// Pure helpers for recording, free of browser globals so they can be unit
// tested.

/** Preferred container/codec combinations, best first. */
const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus", // Chrome, Firefox, Android
  "audio/mp4", // Safari
  "audio/ogg;codecs=opus",
];

/**
 * Picks the first audio format the browser can record. An empty string lets
 * the browser choose its default.
 */
export function pickMimeType(
  isTypeSupported: (type: string) => boolean,
): string {
  return PREFERRED_MIME_TYPES.find((type) => isTypeSupported(type)) ?? "";
}

export type RecordingErrorKind =
  | "unsupported"
  | "permission-denied"
  | "no-microphone"
  | "microphone-busy"
  | "failed";

/** Classifies errors from getUserMedia / MediaRecorder. */
export function classifyRecordingError(error: unknown): RecordingErrorKind {
  const name = error instanceof Error ? error.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "permission-denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "no-microphone";
    case "NotReadableError":
    case "AbortError":
      return "microphone-busy";
    case "NotSupportedError":
      return "unsupported";
    default:
      return "failed";
  }
}

/** User-facing (German) messages per error kind. */
export const RECORDING_ERROR_MESSAGES: Record<RecordingErrorKind, string> = {
  unsupported: "Dieser Browser kann keine Audioaufnahmen machen.",
  "permission-denied":
    "Kein Zugriff auf das Mikrofon. Erlaube den Mikrofonzugriff für nachtschrift in den Browser-Einstellungen und versuche es erneut.",
  "no-microphone": "Es wurde kein Mikrofon gefunden.",
  "microphone-busy":
    "Das Mikrofon ist gerade nicht verfügbar. Wird es von einer anderen App verwendet?",
  failed: "Die Aufnahme ist fehlgeschlagen. Bitte versuche es erneut.",
};

/** Formats a duration as m:ss (or h:mm:ss), e.g. 185000 → "3:05". */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}
