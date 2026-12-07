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

  it("keeps a refusal that comes with a 4xx, such as a body that is not JSON", async () => {
    const call = createApiClient({
      baseUrl: "https://api.test",
      fetch: answering(400, { status: "error", errorMessage: "The request body is not JSON.", errorCode: "INVALID_INPUT" }),
    });
    expect(await call("progress/mark")).toEqual({
      ok: false,
      kind: "refused",
      message: "The request body is not JSON.",
      code: "INVALID_INPUT",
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
      // An unknown status, success without output, a refusal without a message, success with a 5xx.
      answering(200, { status: "maybe", output: 1 }),
      answering(200, { status: "ok" }),
      answering(200, { status: "error" }),
      answering(500, { status: "ok", output: 1 }),
      thrown,
    ];
    for (const fetch of cases) {
      const result = await createApiClient({ baseUrl: "https://api.test", fetch })("system/health");
      expect(result).toMatchObject({ ok: false, kind: "unreachable" });
    }
  });
});
