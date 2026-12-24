# ADR 0003 – AI providers: API key by default, Chrome built-in AI as option

- Status: Accepted
- Date: 2026-12-20

## Context

Chrome's built-in AI (Gemini Nano, Prompt API) is stable on the web since
Chrome 148 and supports German and structured output (`responseConstraint`
with JSON Schema). It is **only available on desktop** (Windows, macOS, Linux,
Chromebook Plus) with considerable hardware requirements (≥ 22 GB free disk,
GPU with > 4 GB VRAM or 16 GB RAM). Chrome for Android and iOS are not
supported. The target device is an Android phone.

## Decision

- All AI features go through one interface, e.g.
  `label(entry)`, `summarize(entry)`, `findCommonalities(entries)`, returning
  structured data.
- Providers implement this interface:
  - **External provider via user-provided API key** – default, works on
    Android. Requests go directly from the browser to the provider. The first
    provider is **OpenAI** (the models behind ChatGPT). This needs an OpenAI
    Platform API key with billing; a ChatGPT subscription does not include
    API access.
  - **Chrome built-in AI** – offered only when
    `LanguageModel.availability()` reports it as usable; the user can switch to
    it. The first model download requires a user gesture.
- Prompts request JSON output so results can be stored without parsing free
  text.
- **Chrome built-in AI (#11):** prompts, JSON schemas and result handling
  live in `src/ai/tasks.ts` and are shared by both providers, so results have
  the same shape. The choice is a device setting. If the built-in model is
  not ready (e.g. the same journal opened on Android), OpenAI is used when a
  key is set. The local provider needs no consent dialog because nothing
  leaves the device.
- **Only OpenAI for the first scope.** Browser requests (CORS) to
  `api.openai.com` were verified on 2026-12-20. Expected cost at journal volume
  is a few cents per month.

### Alternatives considered

- **Google Gemini free tier:** free of charge, and for users in the EEA the
  paid-tier data terms (no training) apply to free usage too. Deferred because
  the Gemini API terms allow only paid services for API clients offered to
  users in the EEA and target professional rather than consumer use.
- **OpenRouter:** offers an OAuth/PKCE login so no API key has to be copied;
  candidate for a later provider.
- **DeepSeek:** rejected – data is stored in China and may be used for
  training.

## Consequences

- AI features work on the phone, but data is sent to the external provider –
  the user must be informed before the first request.
- API keys are stored locally (IndexedDB) in plain text, as is usual for
  bring-your-own-key apps; they are excluded from exports.
- Each external provider must allow direct browser requests (CORS); this is
  verified per provider when it is added.
- The content security policy (`connect-src`) must list the provider endpoints.
