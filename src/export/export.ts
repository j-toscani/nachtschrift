// The journal export (ADR 0006): one ZIP with a readable Markdown file per
// dream, the machine-readable journal.json for a lossless import, and
// optionally the recordings. Settings (API keys!) are never part of it.

import { strToU8, type Zippable, zipSync } from "fflate";
import { entryHeadline, formatEntryDate } from "../journal/entry-text.ts";
import type { DreamEntry } from "../storage/db.ts";

/** Bump when journal.json changes incompatibly; the import checks it. */
export const EXPORT_SCHEMA_VERSION = 1;

export interface ExportedEntry {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  transcript: string;
  labels: string[];
  summary: string;
  /** Path of the Markdown file inside the ZIP. */
  markdown: string;
  /** The recording; `file` is its path inside the ZIP when it was exported. */
  audio: { mimeType: string; durationMs: number; file: string | null } | null;
}

export interface JournalJson {
  schemaVersion: number;
  exportedAt: string;
  entries: ExportedEntry[];
}

export interface ExportInput {
  entries: readonly DreamEntry[];
  /** Recordings by entry id; omit to export without audio. */
  audio?: ReadonlyMap<string, Uint8Array>;
  now?: Date;
}

export function exportFileName(now: Date): string {
  return `nachtschrift-export-${localDate(now)}.zip`;
}

/** Builds the ZIP archive of the journal. */
export function buildExport({
  entries,
  audio,
  now = new Date(),
}: ExportInput): Uint8Array<ArrayBuffer> {
  const files: Zippable = {};
  const usedNames = new Set<string>();
  const exported = entries.map((entry) => {
    const name = uniqueName(entryBaseName(entry), usedNames);
    const markdown = `dreams/${name}.md`;
    const recording = entry.audio ? audio?.get(entry.id) : undefined;
    const audioFile =
      entry.audio && recording
        ? `audio/${name}.${audioExtension(entry.audio.mimeType)}`
        : null;

    files[markdown] = strToU8(entryMarkdown(entry, audioFile));
    // Recordings are compressed already; deflating them only costs time.
    if (audioFile && recording) files[audioFile] = [recording, { level: 0 }];

    return exportedEntry(entry, markdown, audioFile);
  });

  const journal: JournalJson = {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    entries: exported,
  };
  files["journal.json"] = strToU8(`${JSON.stringify(journal, null, 2)}\n`);
  return zipSync(files, { mtime: now });
}

function exportedEntry(
  entry: DreamEntry,
  markdown: string,
  audioFile: string | null,
): ExportedEntry {
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    title: entry.title,
    transcript: entry.transcript,
    labels: entry.labels,
    summary: entry.summary,
    markdown,
    audio: entry.audio
      ? {
          mimeType: entry.audio.mimeType,
          durationMs: entry.audio.durationMs,
          file: audioFile,
        }
      : null,
  };
}

/** The readable file of one dream. */
export function entryMarkdown(
  entry: DreamEntry,
  audioFile: string | null,
): string {
  const date = formatEntryDate(entry);
  const lines = [`# ${entryHeadline(entry) || date}`, "", date, ""];
  if (entry.labels.length > 0) {
    lines.push(`Labels: ${entry.labels.join(", ")}`, "");
  }
  if (entry.summary.trim()) {
    lines.push("## Zusammenfassung", "", entry.summary.trim(), "");
  }
  lines.push("## Traum", "", entry.transcript.trim() || "_Kein Transkript._");
  if (audioFile) lines.push("", `Aufnahme: [${audioFile}](../${audioFile})`);
  return `${lines.join("\n")}\n`;
}

/** `2026-12-19-0712-flying-over-the-city`, in local time. */
export function entryBaseName(
  entry: Pick<DreamEntry, "createdAt" | "title" | "transcript">,
): string {
  const created = new Date(entry.createdAt);
  const time = `${pad(created.getHours())}${pad(created.getMinutes())}`;
  const slug = slugify(entryHeadline(entry));
  return [localDate(created), time, slug].filter(Boolean).join("-");
}

const UMLAUTS: Record<string, string> = {
  ä: "ae",
  ö: "oe",
  ü: "ue",
  ß: "ss",
};

export function slugify(text: string, maxLength = 40): string {
  const slug = text
    .toLowerCase()
    .replace(/[äöüß]/g, (char) => UMLAUTS[char] ?? char)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (slug.length <= maxLength) return slug;
  const cut = slug.slice(0, maxLength);
  const lastDash = cut.lastIndexOf("-");
  return lastDash > 0 ? cut.slice(0, lastDash) : cut;
}

export function audioExtension(mimeType: string): string {
  const type = mimeType.split(";")[0]?.trim().toLowerCase();
  if (type === "audio/webm") return "webm";
  if (type === "audio/ogg") return "ogg";
  if (type === "audio/mp4" || type === "audio/aac") return "m4a";
  if (type === "audio/mpeg") return "mp3";
  if (type === "audio/wav" || type === "audio/x-wav") return "wav";
  return "bin";
}

function uniqueName(base: string, used: Set<string>): string {
  let name = base;
  for (let n = 2; used.has(name); n++) name = `${base}-${n}`;
  used.add(name);
  return name;
}

function localDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
