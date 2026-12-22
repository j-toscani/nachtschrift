import { describe, expect, test } from "bun:test";
import {
  classifyRecordingError,
  formatDuration,
  pickMimeType,
} from "./recording.ts";

describe("pickMimeType", () => {
  test("prefers WebM/Opus when supported", () => {
    expect(pickMimeType(() => true)).toBe("audio/webm;codecs=opus");
  });

  test("falls back to the next supported format", () => {
    expect(pickMimeType((type) => type === "audio/mp4")).toBe("audio/mp4");
  });

  test("lets the browser choose when nothing is supported", () => {
    expect(pickMimeType(() => false)).toBe("");
  });
});

describe("classifyRecordingError", () => {
  const domError = (name: string) => new DOMException("", name);

  test("recognizes a denied microphone permission", () => {
    expect(classifyRecordingError(domError("NotAllowedError"))).toBe(
      "permission-denied",
    );
  });

  test("recognizes a missing or busy microphone", () => {
    expect(classifyRecordingError(domError("NotFoundError"))).toBe(
      "no-microphone",
    );
    expect(classifyRecordingError(domError("NotReadableError"))).toBe(
      "microphone-busy",
    );
  });

  test("treats unknown errors as a failed recording", () => {
    expect(classifyRecordingError(new Error("boom"))).toBe("failed");
    expect(classifyRecordingError("not an error")).toBe("failed");
  });
});

describe("formatDuration", () => {
  test("formats minutes and seconds", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(185_000)).toBe("3:05");
  });

  test("adds hours for long recordings", () => {
    expect(formatDuration(3_725_000)).toBe("1:02:05");
  });
});
