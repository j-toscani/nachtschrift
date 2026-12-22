# ADR 0006 – Export/import format: Markdown and journal.json in a ZIP

- Status: Accepted
- Date: 2026-12-20, revised 2026-12-22 (journal.json instead of YAML front
  matter)

## Context

The export must be human-readable (Markdown), optionally include audio
(user toggle), and be importable again to restore the journal, e.g. on a new
phone. Markdown alone cannot carry audio, and free-form Markdown is hard to
parse back reliably.

## Decision

The export is a single **ZIP** file:

```
nachtschrift-export-2026-12-20.zip
├── journal.json                # machine-readable, for the import
├── dreams/
│   ├── 2026-12-19-0712-flying-over-the-city.md
│   └── …
└── audio/                      # only when "include audio" is enabled
    ├── 2026-12-19-0712-flying-over-the-city.webm
    └── …
```

- **`dreams/*.md`** – one plain Markdown file per dream, readable on its own:
  title, date, labels, summary, transcript and a link to the recording. No
  front matter, so nothing technical gets in the reader's way.
- **`journal.json`** – the machine-readable data for a lossless import:
  `schemaVersion`, `exportedAt` and per entry `id`, `createdAt`, `updatedAt`,
  `title`, `transcript`, `labels`, `summary`, the path of its Markdown file and
  its recording (`mimeType`, `durationMs`, `file` – the path in the ZIP, or
  `null` when audio was not exported).

JSON instead of YAML front matter: the browser parses it natively, so no YAML
library is needed, and the import does not depend on Markdown files that a
user may have edited.

Import reads `journal.json` and merges entries by `id`
(existing entries are not duplicated). Audio is restored when present.

## Consequences

- Readable in any text editor or note app (e.g. Obsidian), and round-trippable
  through `journal.json`. Edits made to the Markdown files are not imported.
- Needs a small ZIP library (e.g. `fflate`); the browser's
  `CompressionStream` only produces gzip/deflate streams, not ZIP archives.
- `schemaVersion` allows future format changes to stay importable.
- The conflict rule for an `id` that exists with different content (keep
  newer by `updatedAt`, or ask) is decided during implementation.
- API keys and settings are not exported.
