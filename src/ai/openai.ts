// OpenAI provider: the Responses API, called directly from the browser with
// the user's own key. Structured Outputs (strict JSON schema) guarantee the
// shape of every answer.

import { dateFormat } from "../journal/entry-text.ts";
import {
  AiError,
  type AiErrorKind,
  type AiProvider,
  type Commonality,
  type CommonalityKind,
  type DatedDream,
  type DreamText,
} from "./provider.ts";

export const OPENAI_ENDPOINT = "https://api.openai.com/v1/responses";
export const DEFAULT_OPENAI_MODEL = "gpt-5.4-mini";

const SYSTEM_PROMPT =
  "Du hilfst beim Führen eines Traumtagebuchs. Du bekommst einen Traum, wie er " +
  "nach dem Aufwachen erzählt wurde (automatisch transkribiert, kann Fehler " +
  "enthalten). Antworte auf Deutsch. Deute den Traum nicht und erfinde nichts dazu.";

const LABEL_INSTRUCTIONS =
  "Vergib 3 bis 8 kurze Labels (je 1 bis 3 Wörter) für die wichtigsten Themen, " +
  "Personen, Orte und Gefühle des Traums. Nenne Personen so, wie sie im Traum " +
  "vorkommen (z. B. „Großmutter“).";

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

const SUMMARY_INSTRUCTIONS =
  "Fasse den Traum in 2 bis 3 Sätzen in der Ich-Form zusammen.";

type FetchLike = (
  input: string,
  init: RequestInit,
) => Promise<Pick<Response, "ok" | "status" | "json">>;

export interface OpenAiOptions {
  apiKey: string;
  model?: string;
  fetch?: FetchLike;
  isOnline?: () => boolean;
}

export class OpenAiProvider implements AiProvider {
  #apiKey: string;
  #model: string;
  #fetch: FetchLike;
  #isOnline: () => boolean;

  constructor({
    apiKey,
    model = DEFAULT_OPENAI_MODEL,
    fetch = (input, init) => globalThis.fetch(input, init),
    isOnline = () => navigator.onLine,
  }: OpenAiOptions) {
    this.#apiKey = apiKey;
    this.#model = model || DEFAULT_OPENAI_MODEL;
    this.#fetch = fetch;
    this.#isOnline = isOnline;
  }

  async label(dream: DreamText): Promise<string[]> {
    const result = await this.#request<{ labels: string[] }>(
      `${SYSTEM_PROMPT}\n\n${LABEL_INSTRUCTIONS}`,
      dreamPrompt(dream),
      "dream_labels",
      {
        labels: { type: "array", items: { type: "string" } },
      },
    );
    return [...new Set(result.labels.map((label) => label.trim()))].filter(
      Boolean,
    );
  }

  async summarize(dream: DreamText): Promise<string> {
    const result = await this.#request<{ summary: string }>(
      `${SYSTEM_PROMPT}\n\n${SUMMARY_INSTRUCTIONS}`,
      dreamPrompt(dream),
      "dream_summary",
      { summary: { type: "string" } },
    );
    return result.summary.trim();
  }

  async findCommonalities(
    dreams: readonly DatedDream[],
  ): Promise<Commonality[]> {
    const result = await this.#request<{ commonalities: RawCommonality[] }>(
      COMMONALITIES_PROMPT,
      commonalitiesPrompt(dreams),
      "dream_commonalities",
      {
        commonalities: {
          type: "array",
          items: {
            type: "object",
            properties: {
              kind: { type: "string", enum: COMMONALITY_KINDS },
              name: { type: "string" },
              description: { type: "string" },
              dreams: { type: "array", items: { type: "string" } },
            },
            required: ["kind", "name", "description", "dreams"],
            additionalProperties: false,
          },
        },
      },
      // Comparing many dreams is real synthesis work.
      "medium",
    );
    return resolveCommonalities(result.commonalities, dreams);
  }

  async #request<T>(
    system: string,
    user: string,
    schemaName: string,
    properties: Record<string, unknown>,
    effort: "low" | "medium" = "low",
  ): Promise<T> {
    if (!this.#isOnline()) throw new AiError("offline", "Browser is offline");

    let response: Pick<Response, "ok" | "status" | "json">;
    try {
      response = await this.#fetch(OPENAI_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.#apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.#model,
          // Low effort keeps simple tasks fast and cheap.
          reasoning: { effort },
          // Dreams are private: don't keep them at OpenAI for later retrieval.
          store: false,
          input: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          text: {
            format: {
              type: "json_schema",
              name: schemaName,
              strict: true,
              schema: {
                type: "object",
                properties,
                required: Object.keys(properties),
                additionalProperties: false,
              },
            },
          },
        }),
      });
    } catch (error) {
      // fetch only rejects when no response arrived at all.
      throw new AiError("offline", `Request failed: ${String(error)}`);
    }

    const body: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const kind = errorKind(response.status, body);
      throw new AiError(kind, `OpenAI answered HTTP ${response.status}`);
    }
    return parseOutput<T>(body);
  }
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

interface RawCommonality {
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

interface ErrorBody {
  error?: { code?: string | null; type?: string | null };
}

export function errorKind(status: number, body: unknown): AiErrorKind {
  const error = (body as ErrorBody | undefined)?.error;
  if (status === 401) return "invalid-key";
  if (status === 429) {
    return error?.code === "insufficient_quota" ||
      error?.type === "insufficient_quota"
      ? "quota"
      : "rate-limit";
  }
  if (error?.code === "model_not_found") return "unknown-model";
  return "failed";
}

interface ResponsesBody {
  output?: {
    type: string;
    content?: { type: string; text?: string; refusal?: string }[];
  }[];
}

/** Takes the JSON text the model produced out of a Responses API answer. */
export function parseOutput<T>(body: unknown): T {
  const contents = ((body as ResponsesBody | undefined)?.output ?? [])
    .filter((item) => item.type === "message")
    .flatMap((item) => item.content ?? []);
  if (contents.some((content) => content.type === "refusal")) {
    throw new AiError("failed", "The model refused to answer");
  }
  const text = contents
    .filter((content) => content.type === "output_text")
    .map((content) => content.text ?? "")
    .join("");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AiError("failed", "The answer was not valid JSON");
  }
}
