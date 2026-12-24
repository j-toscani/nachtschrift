import { describe, expect, test } from "bun:test";
import { OPENAI_ENDPOINT, OpenAiProvider } from "./openai.ts";
import { AiError, type AiErrorKind } from "./provider.ts";

const dream = {
  title: "Flug",
  transcript: "Ich stand auf einem Dach und konnte fliegen.",
};

interface Call {
  url: string;
  init: RequestInit;
  body: {
    model: string;
    store: boolean;
    input: { role: string; content: string }[];
    text: { format: { type: string; strict: boolean; schema: object } };
  };
}

/** A fake OpenAI API answering every request with `status` and `body`. */
function fakeApi(status: number, body: unknown) {
  const calls: Call[] = [];
  const fetch = (url: string, init: RequestInit) => {
    calls.push({
      url,
      init,
      body: JSON.parse(init.body as string) as Call["body"],
    });
    return Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      json: () => Promise.resolve(body),
    });
  };
  return { fetch, calls };
}

function answer(json: unknown) {
  return {
    output: [
      { type: "reasoning", summary: [] },
      {
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify(json) }],
      },
    ],
  };
}

function provider(fetch: ReturnType<typeof fakeApi>["fetch"], online = true) {
  return new OpenAiProvider({
    apiKey: "sk-test",
    model: "test-model",
    fetch,
    isOnline: () => online,
  });
}

async function errorOf(promise: Promise<unknown>): Promise<AiError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AiError) return error;
    throw error;
  }
  throw new Error("expected an AiError");
}

describe("OpenAiProvider", () => {
  test("labels a dream via a strict JSON schema request", async () => {
    const api = fakeApi(
      200,
      answer({ labels: ["Fliegen", " Stadt ", "Fliegen", ""] }),
    );

    const labels = await provider(api.fetch).label(dream);

    expect(labels).toEqual(["Fliegen", "Stadt"]);
    const [call] = api.calls;
    expect(call?.url).toBe(OPENAI_ENDPOINT);
    expect((call?.init.headers as Record<string, string>).Authorization).toBe(
      "Bearer sk-test",
    );
    expect(call?.body.model).toBe("test-model");
    expect(call?.body.store).toBe(false);
    expect(call?.body.text.format.type).toBe("json_schema");
    expect(call?.body.text.format.strict).toBe(true);
    expect(call?.body.input[1]?.content).toContain(dream.transcript);
    expect(call?.body.input[1]?.content).toContain("Titel: Flug");
  });

  test("summarizes a dream", async () => {
    const api = fakeApi(200, answer({ summary: " Ich flog über die Stadt. " }));

    expect(await provider(api.fetch).summarize(dream)).toBe(
      "Ich flog über die Stadt.",
    );
  });

  test("uses the default model when none is set", async () => {
    const api = fakeApi(200, answer({ summary: "x" }));
    await new OpenAiProvider({
      apiKey: "k",
      model: "",
      fetch: api.fetch,
      isOnline: () => true,
    }).summarize(dream);

    expect(api.calls[0]?.body.model).toBe("gpt-5.4-mini");
  });

  test("maps API errors to understandable kinds", async () => {
    const cases: [number, unknown, AiErrorKind][] = [
      [401, { error: { code: "invalid_api_key" } }, "invalid-key"],
      [429, { error: { code: "insufficient_quota" } }, "quota"],
      [429, { error: { code: "rate_limit_exceeded" } }, "rate-limit"],
      [404, { error: { code: "model_not_found" } }, "unknown-model"],
      [500, undefined, "failed"],
    ];
    for (const [status, body, kind] of cases) {
      const api = fakeApi(status, body);
      expect((await errorOf(provider(api.fetch).label(dream))).kind).toBe(kind);
    }
  });

  test("sends nothing while offline", async () => {
    const api = fakeApi(200, answer({ labels: [] }));

    const error = await errorOf(provider(api.fetch, false).label(dream));

    expect(error.kind).toBe("offline");
    expect(api.calls).toEqual([]);
  });

  test("treats a failed connection as offline", async () => {
    const error = await errorOf(
      provider(() => Promise.reject(new TypeError("Failed to fetch"))).label(
        dream,
      ),
    );
    expect(error.kind).toBe("offline");
  });

  test("rejects refusals and malformed answers", async () => {
    const refusal = fakeApi(200, {
      output: [
        { type: "message", content: [{ type: "refusal", refusal: "no" }] },
      ],
    });
    const broken = fakeApi(200, {
      output: [
        { type: "message", content: [{ type: "output_text", text: "{oops" }] },
      ],
    });

    expect((await errorOf(provider(refusal.fetch).label(dream))).kind).toBe(
      "failed",
    );
    expect((await errorOf(provider(broken.fetch).label(dream))).kind).toBe(
      "failed",
    );
  });
});
