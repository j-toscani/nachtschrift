import type { DreamEntry, JournalDb } from "./db.ts";

export interface NewRecording {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

export interface CreateOptions {
  id?: string;
  now?: Date;
}

/**
 * Stores a new recording and its entry in one transaction: either both are
 * saved or neither is. This runs before any processing (e.g. transcription),
 * so a recording is never lost if a later step fails.
 */
export async function createEntryFromRecording(
  db: JournalDb,
  recording: NewRecording,
  { id = crypto.randomUUID(), now = new Date() }: CreateOptions = {},
): Promise<DreamEntry> {
  const timestamp = now.toISOString();
  const entry: DreamEntry = {
    id,
    createdAt: timestamp,
    updatedAt: timestamp,
    title: "",
    transcript: "",
    transcriptionStatus: "pending",
    labels: [],
    summary: "",
    audio: {
      mimeType: recording.mimeType,
      durationMs: recording.durationMs,
      size: recording.blob.size,
    },
  };

  const tx = db.transaction(["entries", "audio"], "readwrite");
  await Promise.all([
    tx.objectStore("entries").add(entry),
    tx.objectStore("audio").add({ entryId: id, blob: recording.blob }),
    tx.done,
  ]);
  return entry;
}

/** All entries, newest first. */
export async function listEntries(db: JournalDb): Promise<DreamEntry[]> {
  const entries = await db.getAllFromIndex("entries", "by-createdAt");
  return entries.reverse();
}

export async function getAudio(
  db: JournalDb,
  entryId: string,
): Promise<Blob | undefined> {
  return (await db.get("audio", entryId))?.blob;
}
