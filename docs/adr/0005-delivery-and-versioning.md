# ADR 0005 – Delivery: nginx image on GHCR, Portainer webhook, release-please

- Status: Accepted
- Date: 2026-12-20

## Context

There is one deployment, managed with Portainer. The app is static (no server
code). Commits follow Conventional Commits, and the version should be derived
from them.

## Decision

GitHub Actions workflow on push to `main`:

1. `bun install --frozen-lockfile`, `bun run check` (lint with type check,
   format check, tests), `bun run build` (runs on every push and on pull
   requests).
2. **release-please** opens or updates a release PR when `feat`, `fix` or
   breaking changes are on `main`. The release PR bumps the version in
   `package.json` and updates `CHANGELOG.md`. Only `feat`, `fix` and breaking
   changes release; all other types (including `perf`) are configured as
   hidden changelog sections and therefore don't.
3. **Steps 4–6 run only when the release PR is merged** (release-please then
   creates the tag and GitHub release). Otherwise the workflow ends after the
   checks: no image, no deployment.
4. Build a Docker image: `nginx` (alpine) serving the static build plus the
   Whisper model files (downloaded from Hugging Face at a pinned revision
   during the image build, see ADR 0002), with an nginx config for SPA
   fallback, correct caching (no-cache for `index.html` and the service
   worker, long cache for hashed assets) and security headers (CSP).
5. Push to **GHCR** as `ghcr.io/j-toscani/nachtschrift:<version>`, `:latest`
   and `:sha-<sha>`.
6. Trigger the **Portainer webhook** (URL stored as repository secret
   `PORTAINER_WEBHOOK_URL`; skipped with a notice when unset) so the stack
   pulls `:latest`.

`package.json` is the single source of truth for the version; the app imports
it at build time.

The app stays below `1.0.0` until we decide otherwise: with
`bump-minor-pre-major`, breaking changes bump the minor version while the
version is `0.x`. `1.0.0` is released deliberately by setting `release-as`
in `release-please-config.json` (and removing it afterwards).

Release tags are plain `v<version>` (e.g. `v0.1.0`), without the package
name (`include-component-in-tag: false`).

There are no manual runs: images are built and deployed only for releases.

## Consequences

- Deployments happen when the release PR is merged – a deliberate release step
  that lets several features ship together.
- The version in `package.json` always matches the latest release; no bot
  pushes directly to `main`, everything goes through pull requests.
- Commits that do not release (e.g. `docs`, `chore`, `refactor`) are checked
  but neither built nor deployed. Their changes ship with the next release.
- Release PRs are opened with the workflow token, which does not trigger
  workflows; checks are not re-run on the release PR itself.
- The repository setting "Allow GitHub Actions to create and approve pull
  requests" must be enabled.
- Portainer stack webhooks require Portainer Business Edition.
- semantic-release was used first; it was replaced because keeping the version
  in `package.json` would have required the bot to push release commits
  directly to `main`.
