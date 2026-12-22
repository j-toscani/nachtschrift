import { describe, expect, test } from "bun:test";
import { entryHeadline, formatLabels, parseLabels } from "./entry-text.ts";

describe("entryHeadline", () => {
  test("prefers the title", () => {
    expect(
      entryHeadline({ title: " Der Wald ", transcript: "Ich lief." }),
    ).toBe("Der Wald");
  });

  test("falls back to the first non-empty transcript line", () => {
    expect(
      entryHeadline({ title: "", transcript: "\n  Ich lief.\nDann flog ich." }),
    ).toBe("Ich lief.");
  });

  test("shortens long lines at a word boundary", () => {
    const line = `${"Wort ".repeat(30)}Ende`;
    const headline = entryHeadline({ title: "", transcript: line });
    expect(headline.endsWith(" …")).toBe(true);
    expect(headline.length).toBeLessThanOrEqual(82);
    expect(headline).not.toContain("Wor …");
  });

  test("is empty without title and transcript", () => {
    expect(entryHeadline({ title: "  ", transcript: "" })).toBe("");
  });
});

describe("labels text", () => {
  test("parses comma-separated labels, trimmed and without duplicates", () => {
    expect(parseLabels(" Fliegen, Stadt ,, Fliegen ,Großmutter ")).toEqual([
      "Fliegen",
      "Stadt",
      "Großmutter",
    ]);
    expect(parseLabels("  ")).toEqual([]);
  });

  test("round-trips through formatLabels", () => {
    const labels = ["Fliegen", "Stadt"];
    expect(parseLabels(formatLabels(labels))).toEqual(labels);
  });
});
