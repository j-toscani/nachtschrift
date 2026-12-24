import type { ImportedEntry } from "../export/import.ts";
import type { DreamEntry, JournalDb } from "./db.ts";

export interface ImportResult {
  added: DreamEntry[];
  updated: DreamEntry[];
  /** Already on the device in the same or a newer version. */
  skipped: number;
}

/**
 * Merges imported entries into the journal by id, in one transaction: either
 * the whole import is applied or nothing is (ADR 0006).
 *
 * Conflict rule: an entry that exists already is replaced only when the
 * imported version is newer (`updatedAt`). A recording on the device is kept
 * when the import brings none.
 */
export async function importEntries(
  db: JournalDb,
  imported: readonly ImportedEntry[],
): Promise<ImportResult> {
  const result: ImportResult = { added: [], updated: [], skipped: 0 };
  const tx = db.transaction(["entries", "audio"], "readwrite");
  const entries = tx.objectStore("entries");
  const audio = tx.objectStore("audio");

  for (const { entry, audio: blob } of imported) {
    const existing = await entries.get(entry.id);
    if (
      existing &&
      Date.parse(existing.updatedAt) >= Date.parse(entry.updatedAt)
    ) {
      result.skipped++;
      continue;
    }

    if (!existing) {
      await entries.add(entry);
      if (blob) await audio.add({ entryId: entry.id, blob });
      result.added.push(entry);
      continue;
    }

    const audioInfo = blob ? entry.audio : existing.audio;
    const merged: DreamEntry = {
      ...entry,
      audio: audioInfo,
      transcriptionStatus:
        entry.transcript.trim() === "" && audioInfo ? "pending" : "done",
    };
    await entries.put(merged);
    if (blob) await audio.put({ entryId: entry.id, blob });
    result.updated.push(merged);
  }

  await tx.done;
  return result;
}
