# nachtschrift

Traumjournal-App: a local-first dream journal PWA. Requirements and architecture
decisions live in [`docs/`](docs/requirements.md).

## Development

Requires [Bun](https://bun.com) **1.5.0 or newer** (for the built-in linter).
Update an older installation with `bun upgrade`.

```sh
bun install       # install dependencies
bun run dev       # start the dev server on http://localhost:3000
bun run build     # build the static site into dist/
bun test          # run the unit tests
bun lint          # lint (type-aware, configured in bunfig.toml)
bun fmt           # format all files
bun run check     # lint + format check + tests (the CI gate)
```

`dist/` is a plain static site and can be served by any static file server.

### Tests

Only unit tests for logic (storage, export format, transcription and AI
helpers, …). UI components are not tested with component tests; end-to-end
tests may be added later if needed.
