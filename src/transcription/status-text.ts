import type { TranscriptionStatus } from "../storage/db.ts";

/** Short German status of an entry's transcription; empty when done. */
export function transcriptionStatusText(
  status: TranscriptionStatus,
  progress: number | undefined,
): string {
  switch (status) {
    case "pending":
      return "Transkript ausstehend";
    case "running":
      return progress === undefined
        ? "Wird transkribiert …"
        : `Wird transkribiert … ${Math.floor(progress * 100)} %`;
    case "failed":
      return "Transkription fehlgeschlagen";
    case "done":
      return "";
  }
}

const megabytes = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });

export function formatMegabytes(bytes: number): string {
  return `${megabytes.format(bytes / 1_000_000)} MB`;
}
