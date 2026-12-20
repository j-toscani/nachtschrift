# ADR 0001 – Frontend stack: Bun + Lit, installable PWA

- Status: Accepted
- Date: 2026-12-20

## Context

The app is a client-only web app that must open fast from the phone's home
screen and work offline. The project should rely on web standards where
possible. Candidates were React and Lit.

## Decision

- **Lit** web components for the UI (`LitElement` with `lit-html` templates).
- **Bun** as runtime, package manager, bundler (`bun build`), test runner
  (`bun test`), linter (`bun lint`) and formatter (`bun fmt`). No ESLint,
  Prettier, Vite or Webpack.
- A **PWA**: web app manifest + service worker that precaches the app shell.

## Consequences

- Lit components are standard custom elements; little framework lock-in and a
  small bundle.
- No virtual DOM ecosystem (React component libraries are not available).
- The service worker is written by hand (no Workbox) unless it becomes complex.
