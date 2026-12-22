# nachtschrift

Traumjournal-App: a local-first dream journal PWA. Requirements and architecture
decisions live in [`docs/`](docs/requirements.md).

## Development

Requires [Bun](https://bun.com) **1.5.0 or newer** (for the built-in linter).
Update an older installation with `bun upgrade`.

```sh
bun install       # install dependencies
bun run dev       # start the dev server on http://localhost:3000
bun run build     # build the static site and service worker into dist/
bun run preview   # serve dist/ on http://localhost:4173 (like nginx)
bun test          # run the unit tests
bun lint          # lint (type-aware, configured in bunfig.toml)
bun fmt           # format all files
bun run check     # lint + format check + tests (the CI gate)
```

`dist/` is a plain static site and can be served by any static file server.

### PWA

The app is an installable PWA that works offline after the first visit:

- `src/manifest.webmanifest` is the web app manifest; icons with stable URLs
  live in `public/` and are copied into `dist/` as they are.
- `scripts/build.ts` bundles the app, then builds the service worker
  (`src/sw/sw.ts` → `dist/sw.js`) with the list of all built files. Its cache
  version is a hash over these files, so every change ships a new `sw.js`.
- A new version is installed in the background and activates the next time
  the app is started after all its windows were closed.
- The dev server (`bun run dev`) registers no service worker. To test offline
  behavior, use `bun run build && bun run preview` (or the Docker image).

### Tests

Only unit tests for logic (storage, export format, transcription and AI
helpers, …). UI components are not tested with component tests; end-to-end
tests may be added later if needed.

## Deployment

Every push to `main` runs the CI workflow (`.github/workflows/ci.yml`):

1. **Checks** – lint, format check, tests and build (also on pull requests).
2. **Release PR** – [release-please](https://github.com/googleapis/release-please)
   opens or updates a release pull request when `feat`, `fix` or breaking
   changes landed on `main`. It bumps the version in `package.json` and
   updates `CHANGELOG.md`. Other types (`docs`, `chore`, `ci`, `refactor`,
   `perf`, …) don't release. With squash merges, the **pull request title** is
   the commit message, so it must follow Conventional Commits.
3. **Release + deployment** – merging the release PR creates the tag and the
   GitHub release. The Docker image (nginx serving the static build) is then
   pushed to `ghcr.io/j-toscani/nachtschrift` as `:<version>`, `:latest` and
   `:sha-<sha>`, and the Portainer webhook is called.

The app shows the version from `package.json`. Images are only built for
releases, so every image in GHCR carries a version tag.

Release PRs are created with the workflow token, so GitHub does not run the
checks on them; the checks already ran for each commit on `main`.

### Enable deployments

1. In GitHub, allow the workflow to open release PRs: _Settings → Actions →
   General → Workflow permissions → Allow GitHub Actions to create and approve
   pull requests_.
2. In Portainer, create a stack with the image
   `ghcr.io/j-toscani/nachtschrift:latest`. nginx in the image listens on
   **port 80** (e.g. for Traefik: `loadbalancer.server.port=80`). If the GHCR
   package is private, add `ghcr.io` as a registry in Portainer with a GitHub
   token that has `read:packages`.
3. In the stack editor, enable **Create a stack webhook** and copy the URL.
   Stack webhooks are a Portainer Business Edition feature. The webhook
   redeploys the stack with the latest image of the same tag (`:latest`).
4. In GitHub, add the URL as repository secret `PORTAINER_WEBHOOK_URL`
   (_Settings → Secrets and variables → Actions_).

Without the secret, the workflow still builds and pushes the image and logs
that the deployment was skipped.

### Run the image locally

```sh
docker build -t nachtschrift .
docker run --rm -p 8080:80 nachtschrift   # http://localhost:8080
```
