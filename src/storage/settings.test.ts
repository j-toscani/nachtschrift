import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { IDBFactory } from "fake-indexeddb";
import { openDB } from "idb";
import { DB_NAME, type JournalDb, openJournalDb } from "./db.ts";
import { listEntries } from "./journal.ts";
import { getSetting, removeSetting, setSetting } from "./settings.ts";

let db: JournalDb;

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  db = await openJournalDb();
});

afterEach(() => db.close());

describe("settings", () => {
  test("are stored, replaced and removed per key", async () => {
    expect(await getSetting(db, "openai")).toBeUndefined();

    await setSetting(db, "openai", { apiKey: "sk-1", model: "m" });
    await setSetting(db, "openai", { apiKey: "sk-2", model: "m" });
    await setSetting(db, "aiConsent", { acceptedAt: "2026-12-22T10:00:00Z" });

    expect(await getSetting(db, "openai")).toEqual({
      apiKey: "sk-2",
      model: "m",
    });

    await removeSetting(db, "openai");
    expect(await getSetting(db, "openai")).toBeUndefined();
    expect(await getSetting(db, "aiConsent")).toEqual({
      acceptedAt: "2026-12-22T10:00:00Z",
    });
  });
});

describe("migration to version 2", () => {
  test("keeps the entries of a version 1 journal and adds settings", async () => {
    db.close();
    globalThis.indexedDB = new IDBFactory();
    // A journal as version 1 created it, with one entry.
    const v1 = await openDB(DB_NAME, 1, {
      upgrade(old) {
        const entries = old.createObjectStore("entries", { keyPath: "id" });
        entries.createIndex("by-createdAt", "createdAt");
        old.createObjectStore("audio", { keyPath: "entryId" });
      },
    });
    await v1.put("entries", {
      id: "kept",
      createdAt: "2026-12-20T06:00:00.000Z",
    });
    v1.close();

    db = await openJournalDb();
    await setSetting(db, "aiConsent", { acceptedAt: "x" });

    expect((await listEntries(db)).map((entry) => entry.id)).toEqual(["kept"]);
    expect(await getSetting(db, "aiConsent")).toEqual({ acceptedAt: "x" });
  });
});
