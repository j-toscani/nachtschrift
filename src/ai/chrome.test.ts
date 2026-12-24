import { describe, expect, test } from "bun:test";
import {
  ChromeAiProvider,
  chromeAiAvailability,
  downloadChromeAi,
  type LanguageModelApi,
} from "./chrome.ts";
import { AiError } from "./provider.ts";

interface Created {
  options: Parameters<LanguageModelApi["create"]>[0];
  prompts: { input: string; constraint: unknown }[];
  destroyed: boolean;
}

/** A fake Prompt API answering every prompt with `answer`. */
function fakeApi(answer: string | Error, availability = "available") {
  const sessions: Created[] = [];
  const api: LanguageModelApi = {
    availability: () =>
      Promise.resolve(availability as "available" | "downloadable"),
    create: (options) => {
      const created: Created = { options, prompts: [], destroyed: false };
      sessions.push(created);
      options.monitor?.(progressTarget);
      return Promise.resolve({
        prompt: (input, promptOptions) => {
          created.prompts.push({
            input,
            constraint: promptOptions?.responseConstraint,
          });
          return answer instanceof Error
            ? Promise.reject(answer)
            : Promise.resolve(answer);
        },
        destroy: () => {
          created.destroyed = true;
        },
      });
    },
  };
  return { api, sessions };
}

const progressTarget = new EventTarget();

const dream = { title: "Flug", transcript: "Ich konnte fliegen." };

async function errorOf(promise: Promise<unknown>): Promise<AiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AiError) return error;
    throw error;
  }
  throw new Error("expected an AiError");
}

describe("ChromeAiProvider", () => {
  test("labels with the shared prompt, a JSON schema and German", async () => {
    const { api, sessions } = fakeApi(
      JSON.stringify({ labels: ["Fliegen", " Fliegen ", "Stadt"] }),
    );

    const labels = await new ChromeAiProvider(api).label(dream);

    expect(labels).toEqual(["Fliegen", "Stadt"]);
    const [session] = sessions;
    expect(session?.options.expectedInputs[0]?.languages).toEqual(["de"]);
    expect(session?.options.initialPrompts?.[0]?.content).toContain(
      "Traumtagebuch",
    );
    expect(session?.prompts[0]?.input).toContain("Ich konnte fliegen.");
    expect(session?.prompts[0]?.constraint).toMatchObject({ type: "object" });
    expect(session?.destroyed).toBe(true);
  });

  test("returns commonalities in the same shape as OpenAI", async () => {
    const { api } = fakeApi(
      JSON.stringify({
        commonalities: [
          {
            kind: "theme",
            name: "Fliegen",
            description: "d",
            dreams: ["T1", "T2"],
          },
        ],
      }),
    );
    const dreams = [
      { id: "a", createdAt: "2026-12-19T06:00:00Z", ...dream },
      { id: "b", createdAt: "2026-12-20T06:00:00Z", ...dream },
    ];

    expect(await new ChromeAiProvider(api).findCommonalities(dreams)).toEqual([
      {
        kind: "theme",
        name: "Fliegen",
        description: "d",
        entryIds: ["a", "b"],
      },
    ]);
  });

  test("maps a too long input and broken answers to AI errors", async () => {
    const tooLarge = fakeApi(
      new DOMException("too long", "QuotaExceededError"),
    );
    const broken = fakeApi("{oops");

    expect(
      (await errorOf(new ChromeAiProvider(tooLarge.api).summarize(dream))).kind,
    ).toBe("too-large");
    expect(
      (await errorOf(new ChromeAiProvider(broken.api).summarize(dream))).kind,
    ).toBe("failed");
    expect(tooLarge.sessions[0]?.destroyed).toBe(true);
  });
});

describe("availability and download", () => {
  test("is unsupported without the Prompt API", async () => {
    expect(await chromeAiAvailability(undefined)).toBe("unsupported");
    expect(await chromeAiAvailability(fakeApi("", "downloadable").api)).toBe(
      "downloadable",
    );
  });

  test("download reports progress and closes the session", async () => {
    const { api, sessions } = fakeApi("");
    const progress: number[] = [];

    const download = downloadChromeAi(
      (fraction) => progress.push(fraction),
      api,
    );
    // Bun has no ProgressEvent; the browser's carries \`loaded\` the same way.
    const event = Object.assign(new Event("downloadprogress"), { loaded: 0.5 });
    progressTarget.dispatchEvent(event);
    await download;

    expect(progress).toEqual([0.5]);
    expect(sessions[0]?.destroyed).toBe(true);
  });
});
