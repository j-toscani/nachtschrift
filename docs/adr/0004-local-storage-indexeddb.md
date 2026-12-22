# ADR 0004 – Storage: IndexedDB, local-first, export as backup

- Status: Accepted
- Date: 2026-12-20

## Context

All data must stay on the device and be exportable. Entries contain audio blobs,
which rules out `localStorage`.

## Decision

- **IndexedDB** stores entries (metadata, transcript, AI results), audio blobs
  and settings.
- Schema changes are done through versioned IndexedDB upgrades (the
  client-side equivalent of migrations).
- Persistent storage is requested via `navigator.storage.persist()`.
- Export produces a file via a download or the Web Share API.

## Consequences

- No server, no account, no sync.
- The export is the only backup; losing the phone without an export loses the
  journal.
- The thin wrapper [`idb`](https://www.npmjs.com/package/idb) (~1 kB) is used
  instead of the raw API: typed schema, promises instead of request events.
  Tests run against `fake-indexeddb`.
- Two object stores: `entries` (metadata, transcript, AI results) and `audio`
  (blobs, keyed by entry id), so listing entries never loads audio. A new
  recording writes both in one transaction.
- Schema migrations are an ordered list in `src/storage/db.ts`; the database
  version is the number of migrations. Released migrations are never changed.
