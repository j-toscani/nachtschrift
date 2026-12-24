import "fake-indexeddb/auto";
import { beforeEach, describe, expect, test } from "bun:test";
import { IDBFactory } from "fake-indexeddb";
import { DB_NAME, DB_VERSION, openJournalDb } from "./db.ts";

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

/** Opens the journal like an older or newer app version would. */
function openRaw(version: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, version);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("open failed"));
  });
}

describe("version upgrades across tabs", () => {
  test("waits for an older tab and reports it, then opens once it closes", async () => {
    const older = await openRaw(DB_VERSION - 1);
    let blocked = false;

    const opening = openJournalDb(DB_NAME, {
      onBlocked: () => {
        blocked = true;
        older.close();
      },
    });
    const db = await opening;

    expect(blocked).toBe(true);
    expect(db.version).toBe(DB_VERSION);
    db.close();
  });

  test("gives way to a newer version and asks for a reload", async () => {
    let versionChange = false;
    const db = await openJournalDb(DB_NAME, {
      onVersionChange: () => {
        versionChange = true;
      },
    });

    // Resolves only if this connection closed itself.
    const newer = await openRaw(DB_VERSION + 1);

    expect(versionChange).toBe(true);
    expect(newer.version).toBe(DB_VERSION + 1);
    newer.close();
    expect(db.version).toBe(DB_VERSION);
  });
});
