import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function withApi(answer: (url: string, init: RequestInit) => unknown, status = 200) {
  vi.stubEnv("NEXT_PUBLIC_API_URL", "https://learn-api.example/");
  const fetch = vi.fn(async (url: string, init: RequestInit) => new Response(JSON.stringify(answer(url, init)), { status }));
  vi.stubGlobal("fetch", fetch);
  const { api } = await import("@/lib/api");
  return { api, fetch };
}

describe("api client", () => {
  it("posts each call to its procedure and reads the envelope's output", async () => {
    const { api, fetch } = await withApi(() => ({ status: "ok", output: { query: "pg", total: 0, hits: [] } }));
    const result = await api.search({ q: "pg", level: "advanced" });
    expect(result.total).toBe(0);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://learn-api.example/catalog/search");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ q: "pg", level: "advanced" });
    expect(init.credentials).toBe("omit");
  });

  it("reads not_found as no record", async () => {
    const { api } = await withApi(() => ({ status: "error", errorMessage: "No such topic", errorCode: "not_found" }), 404);
    expect(await api.topic("nope")).toBeNull();
  });

  it("throws other errors, with their code", async () => {
    const { api } = await withApi(() => ({ status: "error", errorMessage: "Down", errorCode: "internal" }), 500);
    await expect(api.categories()).rejects.toMatchObject({ code: "internal" });
  });

  it("reads a signed-out learner as empty, with credentials sent", async () => {
    const { api, fetch } = await withApi(() => ({ status: "error", errorMessage: "Sign in", errorCode: "unauthenticated" }), 401);
    expect(await api.progress()).toEqual([]);
    expect(await api.viewer()).toBeNull();
    expect(fetch.mock.calls[0]![1].credentials).toBe("include");
  });
});
