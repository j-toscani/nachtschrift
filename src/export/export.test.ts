import { describe, expect, test } from "bun:test";
import { strFromU8, unzipSync } from "fflate";
import type { DreamEntry } from "../storage/db.ts";
import {
  audioExtension,
  buildExport,
  EXPORT_SCHEMA_VERSION,
  entryBaseName,
  exportFileName,
  type JournalJson,
  slugify,
} from "./export.ts";

function entry(overrides: Partial<DreamEntry> = {}): DreamEntry {
  return {
    id: "e1",
    createdAt: "2026-12-19T06:12:00.000Z",
    updatedAt: "2026-12-19T06:20:00.000Z",
    title: "Flug über die Stadt",
    transcript: "Ich konnte fliegen.",
    transcriptionStatus: "done",
    labels: [],
    summary: "",
    audio: null,
    ...overrides,
  };
}

const withAudio = {
  audio: { mimeType: "audio/webm;codecs=opus", durationMs: 4200, size: 3 },
};

function unpack(zip: Uint8Array) {
  const files = unzipSync(zip);
  const journal = JSON.parse(
    strFromU8(files["journal.json"] ?? new Uint8Array()),
  ) as JournalJson;
  const text = (path: string) => strFromU8(files[path] ?? new Uint8Array());
  return { names: Object.keys(files).sort(), journal, text, files };
}

describe("buildExport", () => {
  test("writes a readable Markdown file per dream", () => {
    const { names, text } = unpack(
      buildExport({
        entries: [
          entry({ labels: ["Fliegen", "Stadt"], summary: "Ich flog." }),
        ],
      }),
    );

    expect(names).toEqual([
      "dreams/2026-12-19-0712-flug-ueber-die-stadt.md",
      "journal.json",
    ]);
    expect(text("dreams/2026-12-19-0712-flug-ueber-die-stadt.md")).toBe(
      [
        "# Flug über die Stadt",
        "",
        "Samstag, 19. Dezember 2026 um 07:12",
        "",
        "Labels: Fliegen, Stadt",
        "",
        "## Zusammenfassung",
        "",
        "Ich flog.",
        "",
        "## Traum",
        "",
        "Ich konnte fliegen.",
        "",
      ].join("\n"),
    );
  });

  test("keeps everything an import needs in journal.json", () => {
    const now = new Date("2026-12-22T10:00:00.000Z");
    const dream = entry({ labels: ["Fliegen"], summary: "S" });

    const { journal } = unpack(buildExport({ entries: [dream], now }));

    expect(journal).toEqual({
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: "2026-12-22T10:00:00.000Z",
      entries: [
        {
          id: "e1",
          createdAt: dream.createdAt,
          updatedAt: dream.updatedAt,
          title: dream.title,
          transcript: dream.transcript,
          labels: ["Fliegen"],
          summary: "S",
          markdown: "dreams/2026-12-19-0712-flug-ueber-die-stadt.md",
          audio: null,
        },
      ],
    });
  });

  test("without audio, the ZIP contains no recordings", () => {
    const { names, journal } = unpack(
      buildExport({ entries: [entry(withAudio)] }),
    );

    expect(names.some((name) => name.startsWith("audio/"))).toBe(false);
    expect(journal.entries[0]?.audio).toEqual({
      mimeType: "audio/webm;codecs=opus",
      durationMs: 4200,
      file: null,
    });
  });

  test("with audio, every entry with a recording references an existing file", () => {
    const recording = new Uint8Array([1, 2, 3]);
    const entries = [
      entry({ ...withAudio, id: "a" }),
      entry({ id: "b", createdAt: "2026-12-20T06:00:00.000Z" }),
    ];

    const { journal, files, text } = unpack(
      buildExport({ entries, audio: new Map([["a", recording]]) }),
    );

    const [withRecording, withoutRecording] = journal.entries;
    expect(withRecording?.audio?.file).toBe(
      "audio/2026-12-19-0712-flug-ueber-die-stadt.webm",
    );
    expect(files[withRecording?.audio?.file ?? ""]).toEqual(recording);
    expect(text(withRecording?.markdown ?? "")).toContain(
      "Aufnahme: [audio/2026-12-19-0712-flug-ueber-die-stadt.webm](../audio/2026-12-19-0712-flug-ueber-die-stadt.webm)",
    );
    expect(withoutRecording?.audio).toBeNull();
  });

  test("gives dreams with the same name distinct files", () => {
    const { names } = unpack(
      buildExport({ entries: [entry({ id: "a" }), entry({ id: "b" })] }),
    );

    expect(names).toEqual([
      "dreams/2026-12-19-0712-flug-ueber-die-stadt-2.md",
      "dreams/2026-12-19-0712-flug-ueber-die-stadt.md",
      "journal.json",
    ]);
  });

  test("names a dream without title or transcript by its date", () => {
    const empty = entry({ title: "", transcript: "" });

    const { names, text } = unpack(buildExport({ entries: [empty] }));

    expect(names[0]).toBe("dreams/2026-12-19-0712.md");
    expect(text("dreams/2026-12-19-0712.md")).toContain("_Kein Transkript._");
    expect(text("dreams/2026-12-19-0712.md")).toStartWith(
      "# Samstag, 19. Dezember 2026 um 07:12\n",
    );
  });
});

describe("file names", () => {
  test("export file is named after the local date", () => {
    expect(exportFileName(new Date("2026-12-22T23:30:00.000Z"))).toBe(
      "nachtschrift-export-2026-12-23.zip",
    );
  });

  test("slugs are ASCII, short and cut at a word boundary", () => {
    expect(slugify("Großmutter & ich: Café!")).toBe("grossmutter-ich-cafe");
    expect(
      slugify("ein sehr langer traum über viele dinge und noch mehr"),
    ).toBe("ein-sehr-langer-traum-ueber-viele-dinge");
    expect(entryBaseName(entry({ title: "   " }))).toBe(
      "2026-12-19-0712-ich-konnte-fliegen",
    );
  });

  test("audio extensions follow the recording's type", () => {
    expect(audioExtension("audio/webm;codecs=opus")).toBe("webm");
    expect(audioExtension("audio/mp4")).toBe("m4a");
    expect(audioExtension("audio/ogg; codecs=opus")).toBe("ogg");
    expect(audioExtension("application/octet-stream")).toBe("bin");
  });
});
