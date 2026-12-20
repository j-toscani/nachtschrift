# ADR 0006 – Export/import format: Markdown with front matter in a ZIP

- Status: Accepted
- Date: 2026-12-20

## Context

The export must be human-readable (Markdown), optionally include audio
(user toggle), and be importable again to restore the journal, e.g. on a new
phone. Markdown alone cannot carry audio, and free-form Markdown is hard to
parse back reliably.

## Decision

The export is a single **ZIP** file:

```
nachtschrift-export-2026-12-20.zip
├── dreams/
│   ├── 2026-12-19-0712-flying-over-the-city.md
│   └── …
└── audio/                      # only when "include audio" is enabled
    ├── 2026-12-19-0712-flying-over-the-city.webm
    └── …
```

Each dream is one Markdown file:

- **YAML front matter** holds the machine-readable data: `id`, `createdAt`,
  `updatedAt`, `title`, `labels`, `audio` (relative path or absent),
  `schemaVersion`.
- The **body** is readable on its own: title, date, summary, transcript.

Import reads the ZIP, parses the front matter, and merges entries by `id`
(existing entries are not duplicated). Audio is restored when present.

## Consequences

- Readable in any text editor or note app (e.g. Obsidian), and round-trippable.
- Needs a small ZIP library (e.g. `fflate`); the browser's
  `CompressionStream` only produces gzip/deflate streams, not ZIP archives.
- `schemaVersion` allows future format changes to stay importable.
- The conflict rule for an `id` that exists with different content (keep
  newer by `updatedAt`, or ask) is decided during implementation.
- API keys and settings are not exported.
