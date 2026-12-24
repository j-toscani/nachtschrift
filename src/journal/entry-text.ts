import type { DreamEntry } from "../storage/db.ts";

const MAX_HEADLINE_LENGTH = 80;

/**
 * The text that represents an entry in lists and headings: its title, else the
 * first line of the transcript (shortened), else an empty string – callers then
 * fall back to the date.
 */
export function entryHeadline(
  entry: Pick<DreamEntry, "title" | "transcript">,
): string {
  const title = entry.title.trim();
  if (title) return title;

  const firstLine =
    entry.transcript
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line !== "") ?? "";
  if (firstLine.length <= MAX_HEADLINE_LENGTH) return firstLine;

  const cut = firstLine.slice(0, MAX_HEADLINE_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()} …`;
}

/** `19.12.2026` */
export const dateFormat = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export const dateTimeFormat = new Intl.DateTimeFormat("de-DE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatEntryDate(entry: Pick<DreamEntry, "createdAt">): string {
  return dateTimeFormat.format(new Date(entry.createdAt));
}

/** Labels as typed into one text field, separated by commas. */
export function parseLabels(text: string): string[] {
  const labels = text.split(",").map((label) => label.trim());
  return [...new Set(labels)].filter(Boolean);
}

export function formatLabels(labels: readonly string[]): string {
  return labels.join(", ");
}
