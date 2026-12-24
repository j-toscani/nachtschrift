import { describe, expect, test } from "bun:test";
import { entryPath, isRoutableClick, parseRoute } from "./routes.ts";

describe("parseRoute", () => {
  test("maps the root to the list", () => {
    expect(parseRoute("/")).toEqual({ name: "list" });
  });

  test("maps /insights to the commonalities page", () => {
    expect(parseRoute("/insights")).toEqual({ name: "insights" });
    expect(parseRoute("/insights/")).toEqual({ name: "insights" });
  });

  test("maps /settings to the settings", () => {
    expect(parseRoute("/settings")).toEqual({ name: "settings" });
    expect(parseRoute("/settings/")).toEqual({ name: "settings" });
  });

  test("maps /dreams/:id to an entry, with or without trailing slash", () => {
    expect(parseRoute("/dreams/abc-123")).toEqual({
      name: "entry",
      id: "abc-123",
    });
    expect(parseRoute("/dreams/abc-123/")).toEqual({
      name: "entry",
      id: "abc-123",
    });
  });

  test("round-trips ids through entryPath", () => {
    const id = "a b/ü";
    expect(parseRoute(entryPath(id))).toEqual({ name: "entry", id });
  });

  test("returns not-found for unknown or malformed paths", () => {
    expect(parseRoute("/dreams")).toEqual({ name: "not-found" });
    expect(parseRoute("/dreams/a/b")).toEqual({ name: "not-found" });
    expect(parseRoute("/about")).toEqual({ name: "not-found" });
    expect(parseRoute("/dreams/%E0%A4%A")).toEqual({ name: "not-found" });
  });
});

describe("isRoutableClick", () => {
  const origin = "https://nachtschrift.example";
  const plainClick = {
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
  };
  const link = { origin, target: "", hasDownload: false };

  test("routes a plain left click on a same-origin link", () => {
    expect(isRoutableClick(plainClick, link, origin)).toBe(true);
  });

  test("leaves new-tab clicks and modifier keys to the browser", () => {
    expect(
      isRoutableClick({ ...plainClick, metaKey: true }, link, origin),
    ).toBe(false);
    expect(isRoutableClick({ ...plainClick, button: 1 }, link, origin)).toBe(
      false,
    );
    expect(
      isRoutableClick(plainClick, { ...link, target: "_blank" }, origin),
    ).toBe(false);
  });

  test("leaves other origins and downloads to the browser", () => {
    expect(
      isRoutableClick(
        plainClick,
        { ...link, origin: "https://example.org" },
        origin,
      ),
    ).toBe(false);
    expect(
      isRoutableClick(plainClick, { ...link, hasDownload: true }, origin),
    ).toBe(false);
  });
});
