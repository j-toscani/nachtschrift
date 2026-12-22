import type { DreamEntry, JournalDb, TranscriptionStatus } from "./db.ts";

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

export function getEntry(
  db: JournalDb,
  id: string,
): Promise<DreamEntry | undefined> {
  return db.get("entries", id);
}

/** The fields a user can edit (by hand or by accepting an AI result). */
export type EntryEdit = Partial<
  Pick<DreamEntry, "title" | "transcript" | "labels" | "summary">
>;

/**
 * Applies a user edit and bumps `updatedAt`. Read and write happen in one
 * transaction, so a concurrent change (e.g. a finished transcription) is not
 * overwritten with stale data.
 */
export async function updateEntry(
  db: JournalDb,
  id: string,
  edit: EntryEdit,
  now = new Date(),
): Promise<DreamEntry> {
  const tx = db.transaction("entries", "readwrite");
  const current = await tx.store.get(id);
  if (!current) throw new Error(`Entry ${id} not found`);

  const updated: DreamEntry = {
    ...current,
    ...edit,
    updatedAt: now.toISOString(),
  };
  await Promise.all([tx.store.put(updated), tx.done]);
  return updated;
}

/** Deletes an entry and its audio in one transaction. */
export async function deleteEntry(db: JournalDb, id: string): Promise<void> {
  const tx = db.transaction(["entries", "audio"], "readwrite");
  await Promise.all([
    tx.objectStore("entries").delete(id),
    tx.objectStore("audio").delete(id),
    tx.done,
  ]);
}

/**
 * Changes an entry inside one transaction. Returns the stored entry, or
 * `undefined` if it no longer exists (e.g. deleted while being transcribed).
 */
async function patchEntry(
  db: JournalDb,
  id: string,
  patch: (entry: DreamEntry) => DreamEntry,
): Promise<DreamEntry | undefined> {
  const tx = db.transaction("entries", "readwrite");
  const current = await tx.store.get(id);
  if (!current) {
    await tx.done;
    return undefined;
  }
  const updated = patch(current);
  await Promise.all([tx.store.put(updated), tx.done]);
  return updated;
}

/** Marks the transcription state; not a user edit, so `updatedAt` stays. */
export function setTranscriptionStatus(
  db: JournalDb,
  id: string,
  status: TranscriptionStatus,
): Promise<DreamEntry | undefined> {
  return patchEntry(db, id, (entry) => ({
    ...entry,
    transcriptionStatus: status,
  }));
}

/** Stores a finished transcript; it replaces the previous one. */
export function saveTranscript(
  db: JournalDb,
  id: string,
  transcript: string,
  now = new Date(),
): Promise<DreamEntry | undefined> {
  return patchEntry(db, id, (entry) => ({
    ...entry,
    transcript,
    transcriptionStatus: "done",
    updatedAt: now.toISOString(),
  }));
}

/**
 * Transcriptions that were running when the app was closed never finished:
 * mark them pending again so they are picked up on the next run.
 */
export async function resetInterruptedTranscriptions(
  db: JournalDb,
): Promise<number> {
  const tx = db.transaction("entries", "readwrite");
  let reset = 0;
  for await (const cursor of tx.store) {
    if (cursor.value.transcriptionStatus !== "running") continue;
    await cursor.update({ ...cursor.value, transcriptionStatus: "pending" });
    reset++;
  }
  await tx.done;
  return reset;
}
