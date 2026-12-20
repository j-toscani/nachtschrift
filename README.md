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

## Deployment

Every push to `main` runs the CI workflow (`.github/workflows/ci.yml`):

1. **Checks** – lint, format check, tests and build (also on pull requests).
2. **Release** – [semantic-release](https://semantic-release.gitbook.io)
   derives the next version from the Conventional Commits on `main`. Only
   `feat`, `fix` and breaking changes release; `docs`, `chore`, `ci`,
   `refactor`, `perf`, … don't. With squash merges, the **pull request title**
   is the commit message, so it must follow Conventional Commits.
3. **Image + deployment** – only when a release was published: the Docker image
   (nginx serving the static build) is pushed to
   `ghcr.io/j-toscani/nachtschrift` as `:<version>`, `:latest` and `:sha-<sha>`,
   then the Portainer webhook is called.

The workflow can also be started manually (_Actions → CI → Run workflow_). It
then builds and deploys the current `main` as version `0.0.0-<sha>` without
creating a release – useful to test the pipeline.

### Enable deployments

1. In Portainer, create a stack from [`compose.yaml`](compose.yaml).
   If the GHCR package is private, add `ghcr.io` as a registry in Portainer
   with a GitHub token that has `read:packages`.
2. In the stack editor, enable **Create a stack webhook** and copy the URL.
   Stack webhooks are a Portainer Business Edition feature. The webhook
   redeploys the stack with the latest image of the same tag (`:latest`).
3. In GitHub, add the URL as repository secret `PORTAINER_WEBHOOK_URL`
   (_Settings → Secrets and variables → Actions_).

Without the secret, the workflow still builds and pushes the image and logs
that the deployment was skipped.

### Run the image locally

```sh
docker build --build-arg APP_VERSION=local -t nachtschrift .
docker run --rm -p 8080:80 nachtschrift   # http://localhost:8080
```
