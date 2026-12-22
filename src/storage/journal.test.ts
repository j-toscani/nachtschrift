import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { IDBFactory } from "fake-indexeddb";
import { DB_VERSION, type JournalDb, openJournalDb } from "./db.ts";
import {
  createEntryFromRecording,
  deleteEntry,
  getAudio,
  getEntry,
  listEntries,
  updateEntry,
} from "./journal.ts";

let db: JournalDb;

beforeEach(async () => {
  // A fresh, empty IndexedDB for every test.
  globalThis.indexedDB = new IDBFactory();
  db = await openJournalDb();
});

afterEach(() => db.close());

function recording(text = "audio") {
  return {
    blob: new Blob([text], { type: "audio/webm" }),
    mimeType: "audio/webm",
    durationMs: 3000,
  };
}

describe("createEntryFromRecording", () => {
  test("stores a pending entry together with its audio", async () => {
    const now = new Date("2026-12-22T06:30:00.000Z");
    const entry = await createEntryFromRecording(db, recording("dream"), {
      id: "e1",
      now,
    });

    expect(entry).toEqual({
      id: "e1",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      title: "",
      transcript: "",
      transcriptionStatus: "pending",
      labels: [],
      summary: "",
      audio: { mimeType: "audio/webm", durationMs: 3000, size: 5 },
    });
    expect(await db.get("entries", "e1")).toEqual(entry);
    expect(await (await getAudio(db, "e1"))?.text()).toBe("dream");
  });

  test("stores neither entry nor audio when the transaction fails", async () => {
    // An entry without audio already uses this id: adding the entry fails,
    // while adding the audio alone would succeed and must be rolled back.
    const existing = await createEntryFromRecording(db, recording(), {
      id: "taken",
    });
    await db.delete("audio", "taken");

    await expect(
      createEntryFromRecording(db, recording("other"), { id: "taken" }),
    ).rejects.toThrow();

    expect(await db.getAll("entries")).toEqual([existing]);
    expect(await getAudio(db, "taken")).toBeUndefined();
  });
});

describe("listEntries", () => {
  test("returns entries newest first", async () => {
    for (const [id, iso] of [
      ["b", "2026-12-21T07:00:00.000Z"],
      ["c", "2026-12-22T07:00:00.000Z"],
      ["a", "2026-12-20T07:00:00.000Z"],
    ] as const) {
      await createEntryFromRecording(db, recording(), {
        id,
        now: new Date(iso),
      });
    }

    expect((await listEntries(db)).map((entry) => entry.id)).toEqual([
      "c",
      "b",
      "a",
    ]);
  });

  test("returns an empty list for a new journal", async () => {
    expect(await listEntries(db)).toEqual([]);
  });
});

describe("openJournalDb", () => {
  test("keeps data across reopening (e.g. an app reload)", async () => {
    await createEntryFromRecording(db, recording(), { id: "keep" });
    db.close();

    db = await openJournalDb();
    expect(db.version).toBe(DB_VERSION);
    expect((await listEntries(db)).map((entry) => entry.id)).toEqual(["keep"]);
  });
});

describe("updateEntry", () => {
  test("saves title and transcript and bumps updatedAt", async () => {
    const created = await createEntryFromRecording(db, recording(), {
      id: "e1",
      now: new Date("2026-12-22T06:00:00.000Z"),
    });
    const later = new Date("2026-12-22T08:00:00.000Z");

    const updated = await updateEntry(
      db,
      "e1",
      { title: "Flug über die Stadt", transcript: "Ich konnte fliegen." },
      later,
    );

    expect(updated).toEqual({
      ...created,
      title: "Flug über die Stadt",
      transcript: "Ich konnte fliegen.",
      updatedAt: later.toISOString(),
    });
    expect(await getEntry(db, "e1")).toEqual(updated);
  });

  test("leaves fields that are not part of the edit unchanged", async () => {
    await createEntryFromRecording(db, recording(), { id: "e1" });
    await updateEntry(db, "e1", { transcript: "first" });

    const updated = await updateEntry(db, "e1", { title: "Titel" });

    expect(updated.transcript).toBe("first");
    expect(updated.title).toBe("Titel");
  });

  test("fails for an unknown entry", async () => {
    await expect(updateEntry(db, "missing", { title: "x" })).rejects.toThrow(
      "not found",
    );
  });
});

describe("deleteEntry", () => {
  test("removes the entry and its audio", async () => {
    await createEntryFromRecording(db, recording(), { id: "gone" });
    await createEntryFromRecording(db, recording(), { id: "stays" });

    await deleteEntry(db, "gone");

    expect(await getEntry(db, "gone")).toBeUndefined();
    expect(await getAudio(db, "gone")).toBeUndefined();
    expect((await listEntries(db)).map((entry) => entry.id)).toEqual(["stays"]);
    expect(await getAudio(db, "stays")).toBeDefined();
  });
});
