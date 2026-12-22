# nachtschrift – Requirements

A small dream journal for one person. Dreams are recorded by voice right after
waking up, transcribed into text and kept on the phone. AI helps to label,
summarize and connect dreams.

Architecture decisions are recorded in [`docs/adr`](./adr).

## Target platform

- **Primary device:** Android phone, Chrome, app installed as a PWA.
- **Secondary:** desktop Chrome (enables the built-in on-device AI, see below).
- UI language: German.

## Core features

### F1 – Record a dream

- One prominent action starts an audio recording; stopping it saves the entry.
- The raw audio is stored **before** any processing, so nothing is lost if
  transcription fails or the app is closed.
- Works fully offline.

### F2 – Transcribe

- Transcription runs **after** recording, on the device, with a Whisper model in
  the browser (see [ADR 0002](./adr/0002-transcription-record-then-whisper.md)).
- Runs in the background (Web Worker); the entry shows a pending state until the
  transcript is ready.
- Transcripts are editable by the user.
- An entry can be re-transcribed from its stored audio.
- Model: `whisper-small` (q8). It is served from our own nginx (baked into the
  image at build time), downloaded once by the app and cached; afterwards
  transcription works offline.

### F3 – Journal

- List of entries, newest first, with date, title/first line and labels.
- Detail view: transcript, audio playback, labels, summary.
- Delete an entry (with confirmation).

### F4 – AI features

- **Label** a dream (themes, people, places, emotions).
- **Summarize** a dream.
- **Find commonalities** across several or all dreams.
- AI is optional: the journal is fully usable without it.
- Providers (see [ADR 0003](./adr/0003-ai-provider-abstraction.md)):
  - **Default: external model via user-provided API key.** Works on Android.
    First scope supports **OpenAI only** (ChatGPT models, needs an OpenAI
    Platform API key; a ChatGPT subscription is not enough).
  - **Chrome built-in AI (Gemini Nano)** as a switchable alternative where the
    browser supports it (currently desktop Chrome only).
- AI results are stored with the entry and can be edited or discarded.
- The user is told clearly which data is sent to an external provider before
  the first request.

### F5 – Export & import

- Export all data as one file the user can save or share (download or Web
  Share API).
- Human-readable: one Markdown file per dream (see
  [ADR 0006](./adr/0006-export-import-format.md)).
- Contains transcripts, metadata, labels and summaries.
- Audio is included only when the user enables the **"include audio"** toggle.
- An export can be **imported** again to restore the journal; entries are
  matched by id and not duplicated.
- API keys are **never** part of an export.

## Non-functional requirements

- **Local-first & private:** all data lives in IndexedDB on the device. Nothing
  leaves the device except explicit AI requests to a configured external
  provider.
- **Offline:** app shell, recording, journal and transcription work without a
  network connection after the first load.
- **Durability:** request persistent storage (`navigator.storage.persist()`);
  make export easy to find, since it is the only backup.
- **Fast start:** the app opens from the home screen quickly; small bundle.
- **Web platform first:** prefer standard Web APIs over libraries.
- **Accessibility:** semantic HTML, keyboard operable, visible states for
  loading, errors and empty lists.
- **Design:** first iteration uses default browser styling only. A design is
  created once the first app draft works.

## Tooling & delivery

- Runtime, package manager, bundler, test runner: **Bun**.
- Linting: `bun lint`. Formatting: `bun fmt`.
- UI: **Lit** web components (see [ADR 0001](./adr/0001-frontend-stack.md)).
- Conventional Commits; version is derived from them.
- On every push/merge to `main`: run checks. Only when a `feat`, `fix` or
  breaking change produces a new version: build, publish a Docker image (nginx
  serving the static build) to **GHCR**, then trigger the **Portainer webhook**
  (see [ADR 0005](./adr/0005-delivery-and-versioning.md)).
- One deployment, no staging environment.

## Open questions

1. ~~**Import conflicts:** what happens when an imported entry already exists
   with different content.~~ Decided: the newer version wins
   ([ADR 0006](./adr/0006-export-import-format.md)).
