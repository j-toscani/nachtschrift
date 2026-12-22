// Reads an export (ADR 0006) back. Everything in the file is untrusted input:
// it is validated here, before anything touches the journal.

import { unzipSync } from "fflate";
import type { AudioInfo, DreamEntry } from "../storage/db.ts";
import { EXPORT_SCHEMA_VERSION, type ExportedEntry } from "./export.ts";

/** The whole file cannot be imported; nothing is changed. */
export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportError";
  }
}

export interface ImportedEntry {
  entry: DreamEntry;
  /** The recording, when the export contains it. */
  audio: Blob | null;
}

export interface ParsedImport {
  entries: ImportedEntry[];
  /** Entries in journal.json that are malformed and will not be imported. */
  invalid: number;
}

export function parseImport(zip: Uint8Array): ParsedImport {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(zip);
  } catch (error) {
    throw new ImportError(`Not a ZIP file: ${String(error)}`);
  }

  const journalFile = files["journal.json"];
  if (!journalFile) throw new ImportError("journal.json is missing");
  let journal: unknown;
  try {
    journal = JSON.parse(new TextDecoder().decode(journalFile));
  } catch {
    throw new ImportError("journal.json is not valid JSON");
  }
  if (!isRecord(journal) || !Array.isArray(journal.entries)) {
    throw new ImportError("journal.json has no entries");
  }
  if (journal.schemaVersion !== EXPORT_SCHEMA_VERSION) {
    throw new ImportError(
      `Unsupported schemaVersion ${String(journal.schemaVersion)}`,
    );
  }

  const entries: ImportedEntry[] = [];
  let invalid = 0;
  const seen = new Set<string>();
  for (const raw of journal.entries) {
    if (!isExportedEntry(raw) || seen.has(raw.id)) {
      invalid++;
      continue;
    }
    seen.add(raw.id);
    entries.push(toImportedEntry(raw, files));
  }
  return { entries, invalid };
}

function toImportedEntry(
  raw: ExportedEntry,
  files: Record<string, Uint8Array>,
): ImportedEntry {
  const bytes = raw.audio?.file ? files[raw.audio.file] : undefined;
  const audio =
    raw.audio && bytes
      ? new Blob([new Uint8Array(bytes)], { type: raw.audio.mimeType })
      : null;
  const audioInfo: AudioInfo | null =
    raw.audio && audio
      ? {
          mimeType: raw.audio.mimeType,
          durationMs: raw.audio.durationMs,
          size: audio.size,
        }
      : null;
  const transcript = raw.transcript;

  return {
    audio,
    entry: {
      id: raw.id,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      title: raw.title,
      transcript,
      // A recording without transcript gets transcribed on this device.
      transcriptionStatus:
        transcript.trim() === "" && audio ? "pending" : "done",
      labels: raw.labels,
      summary: raw.summary,
      audio: audioInfo,
    },
  };
}

function isExportedEntry(value: unknown): value is ExportedEntry {
  if (!isRecord(value)) return false;
  const { id, createdAt, updatedAt, title, transcript, labels, summary } =
    value;
  return (
    typeof id === "string" &&
    id !== "" &&
    isTimestamp(createdAt) &&
    isTimestamp(updatedAt) &&
    typeof title === "string" &&
    typeof transcript === "string" &&
    typeof summary === "string" &&
    Array.isArray(labels) &&
    labels.every((label) => typeof label === "string") &&
    (value.audio === null || isExportedAudio(value.audio))
  );
}

function isExportedAudio(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.mimeType === "string" &&
    typeof value.durationMs === "number" &&
    value.durationMs >= 0 &&
    (value.file === null || typeof value.file === "string")
  );
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
