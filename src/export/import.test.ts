import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { IDBFactory } from "fake-indexeddb";
import {
  type DreamEntry,
  type JournalDb,
  openJournalDb,
} from "../storage/db.ts";
import {
  createEntryFromRecording,
  deleteEntry,
  getAudio,
  listEntries,
  saveTranscript,
  updateEntry,
} from "../storage/journal.ts";
import { importEntries } from "../storage/journal-import.ts";
import { buildExport } from "./export.ts";
import { summaryText } from "../components/journal-import.ts";
import { ImportError, parseImport } from "./import.ts";

let db: JournalDb;

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  db = await openJournalDb();
});

afterEach(() => db.close());

async function record(id: string, bytes: number[], at: string) {
  const entry = await createEntryFromRecording(
    db,
    {
      blob: new Blob([new Uint8Array(bytes)], { type: "audio/webm" }),
      mimeType: "audio/webm",
      durationMs: 1000,
    },
    { id, now: new Date(at) },
  );
  return entry;
}

/** Exports the journal as it is now, reading audio like the app does. */
async function exportJournal(includeAudio: boolean): Promise<Uint8Array> {
  const entries = await listEntries(db);
  const audio = new Map<string, Uint8Array>();
  if (includeAudio) {
    for (const entry of entries) {
      const blob = await getAudio(db, entry.id);
      if (blob) audio.set(entry.id, new Uint8Array(await blob.arrayBuffer()));
    }
  }
  return buildExport({ entries, audio });
}

async function importZip(zip: Uint8Array) {
  return importEntries(db, parseImport(zip).entries);
}

async function audioBytes(id: string): Promise<number[] | undefined> {
  const blob = await getAudio(db, id);
  return blob ? [...new Uint8Array(await blob.arrayBuffer())] : undefined;
}

async function seed(): Promise<DreamEntry[]> {
  await record("a", [1, 2, 3], "2026-12-19T06:00:00.000Z");
  await saveTranscript(db, "a", "Ich flog.", new Date("2026-12-19T06:30:00Z"));
  await updateEntry(
    db,
    "a",
    { title: "Flug" },
    new Date("2026-12-19T07:00:00Z"),
  );
  await record("b", [4, 5], "2026-12-20T06:00:00.000Z");
  return listEntries(db);
}

describe("export → import round trip", () => {
  test("restores all entries and recordings after deleting everything", async () => {
    const before = await seed();
    const zip = await exportJournal(true);
    for (const entry of before) await deleteEntry(db, entry.id);

    const result = await importZip(zip);

    expect(result.added.map((entry) => entry.id).sort()).toEqual(["a", "b"]);
    expect(await listEntries(db)).toEqual(before);
    expect(await audioBytes("a")).toEqual([1, 2, 3]);
    expect(await audioBytes("b")).toEqual([4, 5]);
  });

  test("without audio, restores the texts and drops the recordings", async () => {
    await seed();
    const zip = await exportJournal(false);
    for (const entry of await listEntries(db)) await deleteEntry(db, entry.id);

    await importZip(zip);

    const [b, a] = await listEntries(db);
    expect(a?.transcript).toBe("Ich flog.");
    expect(a?.audio).toBeNull();
    expect(b?.audio).toBeNull();
    expect(b?.transcriptionStatus).toBe("done");
    expect(await audioBytes("a")).toBeUndefined();
  });

  test("a recording without transcript is transcribed after the import", async () => {
    await seed();
    const zip = await exportJournal(true);
    await deleteEntry(db, "b");

    const { added } = await importZip(zip);

    expect(added.map((entry) => [entry.id, entry.transcriptionStatus])).toEqual(
      [["b", "pending"]],
    );
  });

  test("importing the same file twice creates no duplicates", async () => {
    await seed();
    const zip = await exportJournal(true);

    const first = await importZip(zip);
    const second = await importZip(zip);

    expect(first).toEqual({ added: [], updated: [], skipped: 2 });
    expect(second.skipped).toBe(2);
    expect(await listEntries(db)).toHaveLength(2);
  });
});

describe("conflicts", () => {
  test("a newer imported version replaces the entry, an older one is skipped", async () => {
    await seed();
    const older = await exportJournal(true);
    await updateEntry(
      db,
      "a",
      { title: "Neuer Titel" },
      new Date("2026-12-21T00:00:00Z"),
    );
    const newer = await exportJournal(true);

    // Older file: the device's newer title stays.
    expect((await importZip(older)).skipped).toBe(2);
    expect((await listEntries(db))[1]?.title).toBe("Neuer Titel");

    // Device goes back to the old state, the newer file wins.
    await updateEntry(
      db,
      "a",
      { title: "Flug" },
      new Date("2026-12-20T00:00:00Z"),
    );
    const result = await importZip(newer);
    expect(result.updated.map((entry) => entry.title)).toEqual(["Neuer Titel"]);
  });

  test("an update without audio keeps the recording on the device", async () => {
    await seed();
    await updateEntry(
      db,
      "a",
      { title: "Neu" },
      new Date("2026-12-21T00:00:00Z"),
    );
    const zip = await exportJournal(false);
    await updateEntry(
      db,
      "a",
      { title: "Alt" },
      new Date("2026-12-20T00:00:00Z"),
    );

    const { updated } = await importZip(zip);

    expect(updated[0]?.title).toBe("Neu");
    expect(updated[0]?.audio?.size).toBe(3);
    expect(await audioBytes("a")).toEqual([1, 2, 3]);
  });
});

describe("invalid files", () => {
  const zipOf = (files: Record<string, string>) =>
    zipSync(
      Object.fromEntries(
        Object.entries(files).map(([name, text]) => [name, strToU8(text)]),
      ),
    );

  test("are rejected as a whole", () => {
    const cases: Uint8Array[] = [
      strToU8("not a zip"),
      zipOf({ "notes.txt": "hi" }),
      zipOf({ "journal.json": "{oops" }),
      zipOf({ "journal.json": JSON.stringify({ entries: {} }) }),
      zipOf({
        "journal.json": JSON.stringify({ schemaVersion: 99, entries: [] }),
      }),
    ];
    for (const zip of cases)
      expect(() => parseImport(zip)).toThrow(ImportError);
  });

  test("malformed entries are counted and left out", () => {
    const valid = {
      id: "ok",
      createdAt: "2026-12-19T06:00:00.000Z",
      updatedAt: "2026-12-19T06:00:00.000Z",
      title: "",
      transcript: "t",
      labels: [],
      summary: "",
      markdown: "dreams/x.md",
      audio: null,
    };
    const zip = zipOf({
      "journal.json": JSON.stringify({
        schemaVersion: 1,
        entries: [
          valid,
          { ...valid, id: "" },
          { ...valid, id: "bad-date", createdAt: "gestern" },
          { ...valid, id: "bad-labels", labels: [1] },
          { ...valid, id: "bad-audio", audio: { mimeType: "audio/webm" } },
          valid,
          "nope",
        ],
      }),
    });

    const parsed = parseImport(zip);

    expect(parsed.entries.map(({ entry }) => entry.id)).toEqual(["ok"]);
    expect(parsed.invalid).toBe(6);
  });
});

describe("import summary text", () => {
  test("names only what happened", () => {
    expect(summaryText({ added: 2, updated: 0, skipped: 1, invalid: 0 })).toBe(
      "Import abgeschlossen: 2 Träume neu hinzugefügt, 1 Traum schon vorhanden.",
    );
    expect(summaryText({ added: 0, updated: 0, skipped: 0, invalid: 0 })).toBe(
      "Die Datei enthält keine Träume.",
    );
  });
});
