// Which provider runs the AI features right now.

import type { AiProviderChoice, OpenAiSettings } from "../storage/db.ts";
import type { LanguageModelAvailability } from "./chrome.ts";

export type ActiveAi =
  { name: "openai"; settings: OpenAiSettings } | { name: "chrome" };

/**
 * Chrome's built-in AI when the user picked it and it is ready; otherwise
 * OpenAI when a key is set (e.g. the same journal opened in a browser without
 * built-in AI); otherwise none.
 */
export function activeAi(
  choice: AiProviderChoice | undefined,
  openai: OpenAiSettings | undefined,
  chrome: LanguageModelAvailability | "unsupported",
): ActiveAi | undefined {
  if (choice?.name === "chrome" && chrome === "available") {
    return { name: "chrome" };
  }
  return openai ? { name: "openai", settings: openai } : undefined;
}

/** Only an external provider needs the user's consent to send dreams. */
export function needsConsent(ai: ActiveAi | undefined): boolean {
  return ai?.name === "openai";
}

/** The provider's name in UI copy, as a sentence subject. */
export function aiName(ai: ActiveAi | undefined): string {
  return ai?.name === "chrome" ? "Die lokale KI" : "OpenAI";
}
