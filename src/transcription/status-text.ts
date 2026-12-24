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
        : `Wird transkribiert … ${formatPercent(progress)}`;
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

/** A share from 0 to 1 as whole percent, rounded down: `42 %`. */
export function formatPercent(fraction: number): string {
  return `${Math.floor(fraction * 100)} %`;
}
