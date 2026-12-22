import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { IDBFactory } from "fake-indexeddb";
import {
  type DreamEntry,
  type JournalDb,
  openJournalDb,
} from "../storage/db.ts";
import {
  createEntryFromRecording,
  deleteEntry,
  getEntry,
} from "../storage/journal.ts";
import { TranscriptionQueue } from "./queue.ts";

let db: JournalDb;

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  db = await openJournalDb();
});

afterEach(() => db.close());

async function entry(id: string) {
  await createEntryFromRecording(
    db,
    { blob: new Blob(["a"]), mimeType: "audio/webm", durationMs: 1000 },
    { id },
  );
}

function queueWith(
  transcribe: (id: string, onProgress: (f: number) => void) => Promise<string>,
) {
  const changes: Pick<DreamEntry, "id" | "transcriptionStatus">[] = [];
  const progress: [string, number | undefined][] = [];
  const queue = new TranscriptionQueue({
    db,
    transcribe,
    onEntryChange: ({ id, transcriptionStatus }) =>
      changes.push({ id, transcriptionStatus }),
    onProgress: (id, fraction) => progress.push([id, fraction]),
  });
  return { queue, changes, progress };
}

describe("TranscriptionQueue", () => {
  test("stores the transcript and reports running → done", async () => {
    await entry("e1");
    const { queue, changes, progress } = queueWith((_, onProgress) => {
      onProgress(0.5);
      onProgress(1);
      return Promise.resolve("Ich flog über die Stadt.");
    });

    queue.enqueue("e1");
    await queue.idle();

    const stored = await getEntry(db, "e1");
    expect(stored?.transcript).toBe("Ich flog über die Stadt.");
    expect(stored?.transcriptionStatus).toBe("done");
    expect(changes).toEqual([
      { id: "e1", transcriptionStatus: "running" },
      { id: "e1", transcriptionStatus: "done" },
    ]);
    expect(progress).toEqual([
      ["e1", 0.5],
      ["e1", 1],
      ["e1", undefined],
    ]);
  });

  test("marks a failed transcription and goes on with the next entry", async () => {
    await entry("bad");
    await entry("good");
    const { queue } = queueWith((id) =>
      id === "bad" ? Promise.reject(new Error("boom")) : Promise.resolve("ok"),
    );

    queue.enqueue("bad");
    queue.enqueue("good");
    await queue.idle();

    expect((await getEntry(db, "bad"))?.transcriptionStatus).toBe("failed");
    expect((await getEntry(db, "bad"))?.transcript).toBe("");
    expect((await getEntry(db, "good"))?.transcript).toBe("ok");
  });

  test("runs one transcription at a time, each entry once", async () => {
    await entry("e1");
    await entry("e2");
    let active = 0;
    let maxActive = 0;
    const calls: string[] = [];
    const { queue } = queueWith(async (id) => {
      calls.push(id);
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return id;
    });

    queue.enqueue("e1");
    queue.enqueue("e2");
    queue.enqueue("e2");
    await queue.idle();

    expect(calls).toEqual(["e1", "e2"]);
    expect(maxActive).toBe(1);
  });

  test("skips entries deleted before or during their transcription", async () => {
    await entry("deleted-before");
    await entry("deleted-during");
    await deleteEntry(db, "deleted-before");
    const { queue, changes } = queueWith(async (id) => {
      await deleteEntry(db, id);
      return "text";
    });

    queue.enqueue("deleted-before");
    queue.enqueue("deleted-during");
    await queue.idle();

    expect(changes).toEqual([
      { id: "deleted-during", transcriptionStatus: "running" },
    ]);
    expect(await getEntry(db, "deleted-during")).toBeUndefined();
  });
});
