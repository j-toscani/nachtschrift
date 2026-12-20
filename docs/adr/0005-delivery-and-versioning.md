# ADR 0005 – Delivery: nginx image on GHCR, Portainer webhook, semantic versioning

- Status: Accepted
- Date: 2026-12-20

## Context

There is one deployment, managed with Portainer. The app is static (no server
code). Commits follow Conventional Commits, and the version should be derived
from them.

## Decision

GitHub Actions workflow on push to `main`:

1. `bun install --frozen-lockfile`, `bun lint`, `bun fmt --check`, `bun test`
   (runs on every push).
2. Determine the next version from Conventional Commits (**semantic-release**),
   create the git tag and GitHub release. Only `feat`, `fix` and breaking
   changes produce a release (`perf` and all other types are configured not
   to release).
3. **Steps 4–7 run only if step 2 published a new release.** Otherwise the
   workflow ends after the checks: no build, no image, no deployment.
4. `bun run build`.
5. Build a Docker image: `nginx` (alpine) serving the static build plus the
   Whisper model files (downloaded from Hugging Face at a pinned revision
   during the image build, see ADR 0002), with an
   nginx config for SPA fallback, correct caching (no-cache for
   `index.html` and the service worker, long cache for hashed assets) and
   security headers (CSP).
6. Push to **GHCR** as `ghcr.io/j-toscani/nachtschrift:<version>` and `:latest`.
7. Trigger the **Portainer webhook** (URL stored as a repository secret) so the
   stack pulls `:latest`.

The version is also injected into the build so the app can display it.

## Consequences

- No manual release step; every merge to `main` with a `feat`/`fix` commit
  produces a new version and deployment.
- Commits that do not bump the version (e.g. `docs`, `chore`, `refactor`) are
  checked but neither built nor deployed. Their changes ship with the next
  `feat`/`fix` release.
- Release-please was considered; it needs a separate release PR, which is more
  ceremony than one deployment needs.
