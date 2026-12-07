import { describe, expect, it, vi } from "vitest";
import { createApiClient, type FetchLike } from "../src/client.js";

function answering(status: number, body: unknown): FetchLike {
  return vi.fn(async () => ({ ok: status < 400, status, json: async () => body }));
}

describe("createApiClient", () => {
  it("posts the input as JSON to /<group>/<name> and reads the output", async () => {
    const fetch = answering(200, { status: "ok", output: { done: ["a"] } });
    const call = createApiClient({ baseUrl: "https://api.test/", fetch, credentials: "include" });
    expect(await call("progress/course", { slug: "x" })).toEqual({ ok: true, output: { done: ["a"] } });
    expect(fetch).toHaveBeenCalledWith(
      "https://api.test/progress/course",
      expect.objectContaining({ method: "POST", body: '{"slug":"x"}', credentials: "include" }),
    );
  });

  it("hands back a refusal with its code", async () => {
    const call = createApiClient({
      baseUrl: "https://api.test",
      fetch: answering(200, { status: "error", errorMessage: "Sign in first.", errorCode: "UNAUTHENTICATED" }),
    });
    expect(await call("progress/course")).toEqual({
      ok: false,
      kind: "refused",
      message: "Sign in first.",
      code: "UNAUTHENTICATED",
    });
  });

  it("reads a failed request, a non-JSON answer and a thrown fetch as unreachable", async () => {
    const thrown: FetchLike = async () => {
      throw new Error("offline");
    };
    const cases: FetchLike[] = [
      answering(502, {}),
      async () => ({ ok: true, status: 200, json: async () => Promise.reject(new Error("bad")) }),
      answering(200, ["not an envelope"]),
      thrown,
    ];
    for (const fetch of cases) {
      const result = await createApiClient({ baseUrl: "https://api.test", fetch })("system/health");
      expect(result).toMatchObject({ ok: false, kind: "unreachable" });
    }
  });
});
