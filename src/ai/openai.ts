// OpenAI provider: the Responses API, called directly from the browser with
// the user's own key. Structured Outputs (strict JSON schema) guarantee the
// shape of every answer.

import {
  AiError,
  type AiErrorKind,
  type AiProvider,
  type Commonality,
  type DatedDream,
  type DreamText,
} from "./provider.ts";
import {
  type AiTaskSpec,
  commonalitiesTask,
  labelTask,
  summaryTask,
} from "./tasks.ts";

export const OPENAI_ENDPOINT = "https://api.openai.com/v1/responses";
export const DEFAULT_OPENAI_MODEL = "gpt-5.4-mini";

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

  label(dream: DreamText): Promise<string[]> {
    return this.#run(labelTask(dream));
  }

  summarize(dream: DreamText): Promise<string> {
    return this.#run(summaryTask(dream));
  }

  findCommonalities(dreams: readonly DatedDream[]): Promise<Commonality[]> {
    return this.#run(commonalitiesTask(dreams));
  }

  async #run<Raw, Result>(task: AiTaskSpec<Raw, Result>): Promise<Result> {
    return task.finish(await this.#request<Raw>(task));
  }

  async #request<T>({
    name,
    system,
    user,
    schema,
    effort,
  }: AiTaskSpec<T, unknown>): Promise<T> {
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
              name,
              strict: true,
              schema,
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
