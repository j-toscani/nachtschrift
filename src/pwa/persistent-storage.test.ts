import { describe, expect, mock, test } from "bun:test";
import { requestPersistentStorage } from "./persistent-storage.ts";

describe("requestPersistentStorage", () => {
  test("does not ask again when storage is already persistent", async () => {
    const persist = mock(() => Promise.resolve(true));
    const result = await requestPersistentStorage({
      persisted: () => Promise.resolve(true),
      persist,
    });
    expect(result).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  test("asks the browser and returns its answer", async () => {
    const result = await requestPersistentStorage({
      persisted: () => Promise.resolve(false),
      persist: () => Promise.resolve(false),
    });
    expect(result).toBe(false);
  });

  test("returns false when the Storage API is not available", async () => {
    expect(await requestPersistentStorage(undefined)).toBe(false);
  });
});
