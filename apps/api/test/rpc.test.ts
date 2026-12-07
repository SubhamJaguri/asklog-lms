import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { ApiError } from "../src/core/errors.js";
import type { AnyApiFunction, Caller } from "../src/core/types.js";
import { functions as appFunctions } from "../src/functions/index.js";

const learner: Caller = { id: "u1", role: "learner" };
const admin: Caller = { id: "u2", role: "admin" };

const functions: AnyApiFunction[] = [
  ...appFunctions,
  {
    name: "test/echo",
    auth: "none",
    inputSchema: z.object({ text: z.string().max(5) }),
    outputSchema: z.object({ text: z.string() }),
    run: async ({ text }) => ({ text }),
  },
  {
    name: "test/me",
    inputSchema: z.object({}),
    outputSchema: z.object({ id: z.string() }),
    run: async (_input, ctx) => ({ id: ctx.caller.id }),
  },
  {
    name: "test/admin",
    auth: "admin",
    inputSchema: z.object({}),
    outputSchema: z.object({ ok: z.boolean() }),
    run: async () => ({ ok: true }),
  },
  {
    name: "test/missing",
    auth: "none",
    inputSchema: z.object({}),
    outputSchema: z.object({}),
    run: async () => {
      throw new ApiError("No such course.", "NOT_FOUND");
    },
  },
  {
    name: "test/crash",
    auth: "none",
    inputSchema: z.object({}),
    outputSchema: z.object({}),
    run: async () => {
      throw new Error("select * from secrets");
    },
  },
  {
    name: "test/bad-output",
    auth: "none",
    inputSchema: z.object({}),
    outputSchema: z.object({ n: z.number() }),
    run: async () => ({ n: "not a number" }),
  },
];

let server: Server;
let base: string;

beforeAll(async () => {
  // The test's caller comes from a header, standing in for the session cookie.
  const app = createApp({
    functions,
    resolveCaller: async (req) => ({ learner, admin })[String(req.headers["x-test-caller"])] ?? null,
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

async function post(path: string, body: unknown, caller?: string) {
  const response = await fetch(`${base}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(caller && { "x-test-caller": caller }) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

describe("POST /<group>/<name>", () => {
  it("runs a public function and answers 200 with its output", async () => {
    expect(await post("system/health", {})).toEqual({ status: 200, body: { status: "ok", output: { status: "ok" } } });
    expect((await post("test/echo", { text: "hi" })).body).toEqual({ status: "ok", output: { text: "hi" } });
  });

  it("refuses input that does not match the schema, saying where", async () => {
    expect((await post("test/echo", { text: "too long" })).body).toMatchObject({
      status: "error",
      errorCode: "INVALID_INPUT",
      errorMessage: expect.stringContaining("text:"),
    });
  });

  it("asks for sign-in, and keeps admin functions to admins", async () => {
    expect((await post("test/me", {})).body).toMatchObject({ status: "error", errorCode: "UNAUTHENTICATED" });
    expect((await post("test/me", {}, "learner")).body).toEqual({ status: "ok", output: { id: "u1" } });
    expect((await post("test/admin", {}, "learner")).body).toMatchObject({ errorCode: "FORBIDDEN" });
    expect((await post("test/admin", {}, "admin")).body).toEqual({ status: "ok", output: { ok: true } });
  });

  it("checks who may call before the input", async () => {
    expect((await post("test/me", { unexpected: "x".repeat(10) })).body).toMatchObject({ errorCode: "UNAUTHENTICATED" });
  });

  it("passes on a refusal's message and code, and hides anything else", async () => {
    expect((await post("test/missing", {})).body).toEqual({
      status: "error",
      errorMessage: "No such course.",
      errorCode: "NOT_FOUND",
    });
    expect((await post("test/crash", {})).body).toEqual({ status: "error", errorMessage: "Internal error" });
    expect((await post("test/bad-output", {})).body).toEqual({ status: "error", errorMessage: "Internal error" });
  });

  it("names an unknown function only when it looks like a name", async () => {
    expect((await post("test/nope", {})).body).toEqual({
      status: "error",
      errorMessage: "Unknown function: test/nope",
      errorCode: "UNKNOWN_FUNCTION",
    });
    expect((await post("Test/NOPE", {})).body).toMatchObject({ errorMessage: "Unknown function." });
  });

  it("answers 400 to a body that is not JSON, still as an envelope", async () => {
    expect(await post("test/echo", "{not json")).toEqual({
      status: 400,
      body: { status: "error", errorMessage: "The request body is not JSON.", errorCode: "INVALID_INPUT" },
    });
  });
});

describe("a session lookup that fails", () => {
  it("answers the internal error envelope and runs nothing", async () => {
    let ran = false;
    const app = createApp({
      functions: [
        {
          name: "test/me",
          inputSchema: z.object({}),
          outputSchema: z.object({}),
          run: async () => {
            ran = true;
            return {};
          },
        },
      ],
      resolveCaller: async () => {
        throw new Error("connection refused: postgres://secret@db");
      },
    });
    const failing = app.listen(0);
    await new Promise((resolve) => failing.once("listening", resolve));
    const url = `http://127.0.0.1:${(failing.address() as AddressInfo).port}`;
    try {
      for (const [path, body] of [
        ["test/me", {}],
        ["api", { function: "test/me" }],
      ] as const) {
        const response = await fetch(`${url}/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ status: "error", errorMessage: "Internal error" });
      }
      expect(ran).toBe(false);
    } finally {
      await new Promise<void>((resolve) => failing.close(() => resolve()));
    }
  });
});

describe("POST /api", () => {
  it("runs a batch in order, each call on its own", async () => {
    const { body } = await post(
      "api",
      [
        { function: "test/echo", data: { text: "a" } },
        { function: "test/me" },
        { function: "test/missing" },
      ],
      "learner",
    );
    expect(body).toEqual([
      { status: "ok", output: { text: "a" } },
      { status: "ok", output: { id: "u1" } },
      { status: "error", errorMessage: "No such course.", errorCode: "NOT_FOUND" },
    ]);
  });

  it("refuses a batch larger than allowed", async () => {
    const calls = Array.from({ length: 21 }, () => ({ function: "system/health" }));
    expect((await post("api", calls)).body).toMatchObject({ status: "error", errorCode: "INVALID_INPUT" });
  });
});
