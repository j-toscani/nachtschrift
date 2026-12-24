import type { Analysis, JournalDb } from "./db.ts";

export async function saveAnalysis(
  db: JournalDb,
  analysis: Analysis,
): Promise<void> {
  await db.put("analyses", analysis);
}

/** All saved analyses, newest first. */
export async function listAnalyses(db: JournalDb): Promise<Analysis[]> {
  const analyses = await db.getAllFromIndex("analyses", "by-createdAt");
  return analyses.reverse();
}

export async function deleteAnalysis(db: JournalDb, id: string): Promise<void> {
  await db.delete("analyses", id);
}
