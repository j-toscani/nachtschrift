import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { IDBFactory } from "fake-indexeddb";
import { deleteAnalysis, listAnalyses, saveAnalysis } from "./analyses.ts";
import { type Analysis, type JournalDb, openJournalDb } from "./db.ts";

let db: JournalDb;

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  db = await openJournalDb();
});

afterEach(() => db.close());

function analysis(id: string, createdAt: string): Analysis {
  return {
    id,
    createdAt,
    from: "",
    to: "",
    entryIds: ["a", "b"],
    commonalities: [
      { kind: "theme", name: "Fliegen", description: "", entryIds: ["a", "b"] },
    ],
  };
}

test("analyses are saved, listed newest first and deleted", async () => {
  await saveAnalysis(db, analysis("old", "2026-12-20T10:00:00.000Z"));
  await saveAnalysis(db, analysis("new", "2026-12-22T10:00:00.000Z"));

  expect((await listAnalyses(db)).map((a) => a.id)).toEqual(["new", "old"]);

  await deleteAnalysis(db, "old");
  expect(await listAnalyses(db)).toEqual([
    analysis("new", "2026-12-22T10:00:00.000Z"),
  ]);
});
