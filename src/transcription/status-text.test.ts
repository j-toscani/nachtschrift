import { describe, expect, test } from "bun:test";
import { formatMegabytes, transcriptionStatusText } from "./status-text.ts";

describe("transcriptionStatusText", () => {
  test("describes each state, with progress while running", () => {
    expect(transcriptionStatusText("pending", undefined)).toBe(
      "Transkript ausstehend",
    );
    expect(transcriptionStatusText("running", undefined)).toBe(
      "Wird transkribiert …",
    );
    expect(transcriptionStatusText("running", 0.426)).toBe(
      "Wird transkribiert … 42 %",
    );
    expect(transcriptionStatusText("failed", undefined)).toBe(
      "Transkription fehlgeschlagen",
    );
    expect(transcriptionStatusText("done", undefined)).toBe("");
  });
});

describe("formatMegabytes", () => {
  test("rounds to whole megabytes with German grouping", () => {
    expect(formatMegabytes(251_000_000)).toBe("251 MB");
    expect(formatMegabytes(2_500_400_000)).toBe("2.500 MB");
  });
});
