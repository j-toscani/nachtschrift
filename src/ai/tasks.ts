// The AI tasks, independent of the provider: prompts, the JSON schema of the
// answer, and how the answer becomes a result. Every provider runs the same
// tasks, so results have the same shape whichever one is used.

import { dateFormat } from "../journal/entry-text.ts";
import type {
  Commonality,
  CommonalityKind,
  DatedDream,
  DreamText,
} from "./provider.ts";

export interface AiTaskSpec<Raw, Result> {
  /** Name of the answer schema. */
  name: string;
  system: string;
  user: string;
  /** JSON schema the answer must follow (strict: all fields required). */
  schema: Record<string, unknown>;
  /** How much thinking the task deserves, where a provider supports it. */
  effort: "low" | "medium";
  finish(raw: Raw): Result;
}

const SYSTEM_PROMPT =
  "Du hilfst beim Führen eines Traumtagebuchs. Du bekommst einen Traum, wie er " +
  "nach dem Aufwachen erzählt wurde (automatisch transkribiert, kann Fehler " +
  "enthalten). Antworte auf Deutsch. Deute den Traum nicht und erfinde nichts dazu.";

const LABEL_INSTRUCTIONS =
  "Vergib 3 bis 8 kurze Labels (je 1 bis 3 Wörter) für die wichtigsten Themen, " +
  "Personen, Orte und Gefühle des Traums. Nenne Personen so, wie sie im Traum " +
  "vorkommen (z. B. „Großmutter“).";

const SUMMARY_INSTRUCTIONS =
  "Fasse den Traum in 2 bis 3 Sätzen in der Ich-Form zusammen.";

const COMMONALITIES_PROMPT =
  "Du hilfst beim Führen eines Traumtagebuchs. Du bekommst mehrere Träume, " +
  "jeweils mit einer Kennung wie T1 und dem Datum (automatisch transkribiert, " +
  "kann Fehler enthalten). Finde, was in mindestens zwei Träumen wiederkehrt: " +
  "Themen, Personen, Orte und Gefühle. Gib zu jeder Gemeinsamkeit einen kurzen " +
  "Namen, ein bis zwei Sätze, worin sie sich zeigt, und die Kennungen aller " +
  "Träume, in denen sie vorkommt. Ordne nach Häufigkeit, höchstens 12 Einträge. " +
  "Antworte auf Deutsch. Deute die Träume nicht und erfinde nichts dazu.";

const COMMONALITY_KINDS: readonly CommonalityKind[] = [
  "theme",
  "person",
  "place",
  "emotion",
];

function objectSchema(
  properties: Record<string, unknown>,
): Record<string, unknown> {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

export function labelTask(
  dream: DreamText,
): AiTaskSpec<{ labels: string[] }, string[]> {
  return {
    name: "dream_labels",
    system: `${SYSTEM_PROMPT}\n\n${LABEL_INSTRUCTIONS}`,
    user: dreamPrompt(dream),
    schema: objectSchema({
      labels: { type: "array", items: { type: "string" } },
    }),
    effort: "low",
    finish: ({ labels }) =>
      [...new Set(labels.map((label) => label.trim()))].filter(Boolean),
  };
}

export function summaryTask(
  dream: DreamText,
): AiTaskSpec<{ summary: string }, string> {
  return {
    name: "dream_summary",
    system: `${SYSTEM_PROMPT}\n\n${SUMMARY_INSTRUCTIONS}`,
    user: dreamPrompt(dream),
    schema: objectSchema({ summary: { type: "string" } }),
    effort: "low",
    finish: ({ summary }) => summary.trim(),
  };
}

export function commonalitiesTask(
  dreams: readonly DatedDream[],
): AiTaskSpec<{ commonalities: RawCommonality[] }, Commonality[]> {
  return {
    name: "dream_commonalities",
    system: COMMONALITIES_PROMPT,
    user: commonalitiesPrompt(dreams),
    schema: objectSchema({
      commonalities: {
        type: "array",
        items: objectSchema({
          kind: { type: "string", enum: COMMONALITY_KINDS },
          name: { type: "string" },
          description: { type: "string" },
          dreams: { type: "array", items: { type: "string" } },
        }),
      },
    }),
    // Comparing many dreams is real synthesis work.
    effort: "medium",
    finish: ({ commonalities }) => resolveCommonalities(commonalities, dreams),
  };
}

function dreamPrompt({ title, transcript }: DreamText): string {
  const heading = title.trim() ? `Titel: ${title.trim()}\n\n` : "";
  return `${heading}Traum:\n${transcript.trim()}`;
}

/** Dreams are numbered T1, T2, …: short ids the model copies reliably. */
export function dreamRef(index: number): string {
  return `T${index + 1}`;
}

export function commonalitiesPrompt(dreams: readonly DatedDream[]): string {
  return dreams
    .map((dream, index) => {
      const date = dateFormat.format(new Date(dream.createdAt));
      const title = dream.title.trim() ? ` – ${dream.title.trim()}` : "";
      return `## ${dreamRef(index)} (${date})${title}\n${dream.transcript.trim()}`;
    })
    .join("\n\n");
}

export interface RawCommonality {
  kind: CommonalityKind;
  name: string;
  description: string;
  dreams: string[];
}

/**
 * Maps the model's dream refs back to entry ids. Unknown refs are dropped,
 * and so is anything that does not recur in at least two dreams.
 */
export function resolveCommonalities(
  raw: readonly RawCommonality[],
  dreams: readonly DatedDream[],
): Commonality[] {
  const ids = new Map(
    dreams.map((dream, index) => [dreamRef(index), dream.id]),
  );
  return raw.flatMap(({ kind, name, description, dreams: refs }) => {
    const entryIds = [
      ...new Set(
        refs.flatMap((ref) => ids.get(ref.trim().toUpperCase()) ?? []),
      ),
    ];
    if (entryIds.length < 2 || !name.trim()) return [];
    return [
      { kind, name: name.trim(), description: description.trim(), entryIds },
    ];
  });
}
