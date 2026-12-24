import { describe, expect, test } from "bun:test";
import type { DreamEntry } from "../storage/db.ts";
import { estimateTokens, selectDreams } from "./selection.ts";

function entry(id: string, createdAt: string, transcript = "Text"): DreamEntry {
  return {
    id,
    createdAt,
    updatedAt: createdAt,
    title: "",
    transcript,
    transcriptionStatus: "done",
    labels: [],
    summary: "",
    audio: null,
  };
}

const entries = [
  entry("c", "2026-12-21T05:00:00.000Z"),
  entry("empty", "2026-12-20T12:00:00.000Z", "  "),
  // 23:30 UTC is already the next day in Berlin (test time zone).
  entry("b", "2026-12-19T23:30:00.000Z"),
  entry("a", "2026-12-19T06:00:00.000Z"),
];

describe("selectDreams", () => {
  test("without a range takes every dream with a transcript, oldest first", () => {
    expect(
      selectDreams(entries, { from: "", to: "" }).map((d) => d.id),
    ).toEqual(["a", "b", "c"]);
  });

  test("filters by local calendar day, both ends included", () => {
    const ids = (from: string, to: string) =>
      selectDreams(entries, { from, to }).map((dream) => dream.id);

    expect(ids("2026-12-20", "")).toEqual(["b", "c"]);
    expect(ids("", "2026-12-19")).toEqual(["a"]);
    expect(ids("2026-12-20", "2026-12-20")).toEqual(["b"]);
  });
});

describe("estimateTokens", () => {
  test("grows with the text and the number of dreams", () => {
    const one = selectDreams(
      [entry("a", "2026-12-19T06:00:00Z", "x".repeat(350))],
      {
        from: "",
        to: "",
      },
    );
    expect(estimateTokens(one)).toBe(112);
    expect(estimateTokens([])).toBe(0);
  });
});
