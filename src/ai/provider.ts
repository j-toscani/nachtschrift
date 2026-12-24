// The interface every AI provider implements (ADR 0003). Results are
// structured data, never free text that would need parsing.

/** What a provider gets to see of a dream. */
export interface DreamText {
  title: string;
  transcript: string;
}

/** A dream as part of an analysis across dreams. */
export interface DatedDream extends DreamText {
  id: string;
  createdAt: string;
}

export type CommonalityKind = "theme" | "person" | "place" | "emotion";

/** Something that recurs in several dreams. */
export interface Commonality {
  kind: CommonalityKind;
  name: string;
  description: string;
  /** The dreams it occurs in: at least two. */
  entryIds: string[];
}

export interface AiProvider {
  /** Short German labels: themes, people, places, emotions. */
  label(dream: DreamText): Promise<string[]>;
  /** A short German summary. */
  summarize(dream: DreamText): Promise<string>;
  /** Recurring themes, people, places and emotions across dreams. */
  findCommonalities(dreams: readonly DatedDream[]): Promise<Commonality[]>;
}

export type AiErrorKind =
  | "invalid-key"
  | "quota"
  | "rate-limit"
  | "unknown-model"
  | "offline"
  | "unavailable"
  | "too-large"
  | "failed";

export class AiError extends Error {
  constructor(
    readonly kind: AiErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "AiError";
  }
}

export const AI_ERROR_MESSAGES: Record<AiErrorKind, string> = {
  "invalid-key":
    "OpenAI hat den API-Schlüssel abgelehnt. Prüfe ihn in den Einstellungen.",
  quota:
    "Dein OpenAI-Guthaben ist aufgebraucht oder die Abrechnung ist nicht eingerichtet.",
  "rate-limit": "Zu viele Anfragen. Bitte versuche es in einer Minute erneut.",
  "unknown-model":
    "Das eingestellte Modell ist nicht verfügbar. Prüfe den Modellnamen in den Einstellungen.",
  offline: "Keine Internetverbindung. KI-Funktionen brauchen Internet.",
  unavailable:
    "Die lokale KI ist gerade nicht verfügbar. Prüfe die Einstellungen oder nutze OpenAI.",
  "too-large":
    "Das ist zu viel Text für die lokale KI. Wähle einen kürzeren Zeitraum.",
  failed: "Die KI-Anfrage ist fehlgeschlagen. Bitte versuche es erneut.",
};
