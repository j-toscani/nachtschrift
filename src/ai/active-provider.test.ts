import { describe, expect, test } from "bun:test";
import { activeAi, needsConsent } from "./active-provider.ts";

const key = { apiKey: "k", model: "" };

describe("activeAi", () => {
  test("uses built-in AI only when picked and ready", () => {
    expect(activeAi({ name: "chrome" }, key, "available")).toEqual({
      name: "chrome",
    });
    expect(activeAi({ name: "chrome" }, undefined, "available")).toEqual({
      name: "chrome",
    });
    expect(activeAi({ name: "openai" }, key, "available")?.name).toBe("openai");
    expect(activeAi(undefined, key, "available")?.name).toBe("openai");
  });

  test("falls back to OpenAI, or none, when built-in AI is not ready", () => {
    expect(activeAi({ name: "chrome" }, key, "downloadable")?.name).toBe(
      "openai",
    );
    expect(
      activeAi({ name: "chrome" }, undefined, "unsupported"),
    ).toBeUndefined();
    expect(activeAi(undefined, undefined, "available")).toBeUndefined();
  });

  test("only OpenAI asks for consent", () => {
    expect(needsConsent({ name: "chrome" })).toBe(false);
    expect(needsConsent(activeAi(undefined, key, "unsupported"))).toBe(true);
  });
});
