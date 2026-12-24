// Chrome's built-in AI (Gemini Nano via the Prompt API, ADR 0003): runs on
// the device, nothing leaves it. Desktop Chrome only; elsewhere the API does
// not exist and the option is not offered.

import {
  AiError,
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

// The part of the Prompt API this app uses (not in TypeScript's DOM types).
export type LanguageModelAvailability =
  "unavailable" | "downloadable" | "downloading" | "available";

interface LanguageOptions {
  expectedInputs: { type: "text"; languages: string[] }[];
  expectedOutputs: { type: "text"; languages: string[] }[];
}

interface CreateOptions extends LanguageOptions {
  initialPrompts?: { role: "system"; content: string }[];
  monitor?: (monitor: EventTarget) => void;
}

interface LanguageModelSession {
  prompt(
    input: string,
    options?: { responseConstraint?: Record<string, unknown> },
  ): Promise<string>;
  destroy(): void;
}

export interface LanguageModelApi {
  availability(options: LanguageOptions): Promise<LanguageModelAvailability>;
  create(options: CreateOptions): Promise<LanguageModelSession>;
}

/** German in and out; the model downloads German support if needed. */
const GERMAN: LanguageOptions = {
  expectedInputs: [{ type: "text", languages: ["de"] }],
  expectedOutputs: [{ type: "text", languages: ["de"] }],
};

/** The browser's Prompt API, if it has one. */
export function languageModelApi(): LanguageModelApi | undefined {
  return (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;
}

/** Whether built-in AI can be used for German here: "unsupported" if not at all. */
export async function chromeAiAvailability(
  api = languageModelApi(),
): Promise<LanguageModelAvailability | "unsupported"> {
  if (!api) return "unsupported";
  try {
    return await api.availability(GERMAN);
  } catch (error) {
    console.warn("Built-in AI availability check failed", error);
    return "unavailable";
  }
}

/**
 * Downloads the model. Must run from a user gesture (click); `onProgress`
 * gets the share loaded, 0 to 1.
 */
export async function downloadChromeAi(
  onProgress: (fraction: number) => void,
  api = languageModelApi(),
): Promise<void> {
  if (!api) throw new AiError("unavailable", "No Prompt API in this browser");
  const session = await api.create({
    ...GERMAN,
    monitor(monitor) {
      monitor.addEventListener("downloadprogress", (event) => {
        onProgress((event as ProgressEvent).loaded);
      });
    },
  });
  session.destroy();
}

export class ChromeAiProvider implements AiProvider {
  #api: LanguageModelApi;

  constructor(api = languageModelApi()) {
    if (!api) throw new AiError("unavailable", "No Prompt API in this browser");
    this.#api = api;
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

  /** One fresh session per task: no answer leaks into the next one. */
  async #run<Raw, Result>(task: AiTaskSpec<Raw, Result>): Promise<Result> {
    let session: LanguageModelSession;
    try {
      session = await this.#api.create({
        ...GERMAN,
        initialPrompts: [{ role: "system", content: task.system }],
      });
    } catch (error) {
      throw new AiError(
        "unavailable",
        `Could not start the model: ${String(error)}`,
      );
    }

    try {
      const text = await session.prompt(task.user, {
        responseConstraint: task.schema,
      });
      return task.finish(parseJson<Raw>(text));
    } catch (error) {
      if (error instanceof AiError) throw error;
      if (
        error instanceof DOMException &&
        error.name === "QuotaExceededError"
      ) {
        throw new AiError("too-large", "Input exceeds the context window");
      }
      throw new AiError("failed", `Prompt failed: ${String(error)}`);
    } finally {
      session.destroy();
    }
  }
}

function parseJson<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AiError("failed", "The answer was not valid JSON");
  }
}
