# nachtschrift – project rules

## Branch naming

This rule replaces any general branch naming convention for this project.

Pattern: `<type>/<ticket-name>-<ticket-number>`

- `<type>`: one of `feat`, `fix`, `ci`, `chore` – the same type as the
  Conventional Commit(s) on the branch.
- `<ticket-name>`: short kebab-case name of the GitHub issue (English, 2–5
  words).
- `<ticket-number>`: the GitHub issue number, without `#`.

Examples:

- `chore/project-skeleton-1`
- `ci/ci-pipeline-portainer-2`
- `feat/record-dream-audio-4`
- `fix/import-duplicates-8`
