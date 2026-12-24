// Which dreams go into an analysis, and roughly how large the request gets.

import type { DatedDream } from "../ai/provider.ts";
import type { DreamEntry } from "../storage/db.ts";

/** A time range as typed into date inputs (`YYYY-MM-DD`, local); "" = open. */
export interface DateRange {
  from: string;
  to: string;
}

/**
 * Above this the user confirms before sending: a request this large takes
 * longer and costs noticeably more (roughly 100 dreams of average length).
 */
export const LARGE_ANALYSIS_TOKENS = 20_000;

/** Dreams with a transcript inside the range, oldest first. */
export function selectDreams(
  entries: readonly DreamEntry[],
  { from, to }: DateRange,
): DatedDream[] {
  return entries
    .filter((entry) => entry.transcript.trim() !== "")
    .filter((entry) => {
      const day = localDay(entry.createdAt);
      return (!from || day >= from) && (!to || day <= to);
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(({ id, createdAt, title, transcript }) => ({
      id,
      createdAt,
      title,
      transcript,
    }));
}

/**
 * A rough token estimate: German text averages about 3.5 characters per
 * token, plus a little per dream for its heading.
 */
export function estimateTokens(dreams: readonly DatedDream[]): number {
  const chars = dreams.reduce(
    (sum, dream) => sum + dream.title.length + dream.transcript.length,
    0,
  );
  return Math.ceil(chars / 3.5) + dreams.length * 12;
}

function localDay(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
