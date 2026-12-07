/**
 * Request budgets on the catalog's public reads (src/core/budget.ts): one
 * client cannot spend more than its share of an expensive read, a batch
 * counts each call, and the budget comes back after a minute.
 */
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import type { Envelope } from "@asklog-lms/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { resetBudgets, spend } from "../src/core/budget.js";
import { functions } from "../src/functions/index.js";
import { useTestDatabase } from "./helpers/database.js";

useTestDatabase();

let server: Server;
let base: string;

beforeAll(async () => {
  server = createApp({ functions, resolveCaller: async () => null }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(() => resetBudgets());

afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

async function post(path: string, body: unknown): Promise<Envelope | Envelope[]> {
  const response = await fetch(`${base}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await response.json()) as Envelope | Envelope[];
}

describe("catalog request budgets", () => {
  it("stops one client's searches at 30 a minute, other reads still answering", async () => {
    for (let i = 0; i < 30; i++) expect(await post("catalog/search", { query: "k3s" })).toMatchObject({ status: "ok" });
    expect(await post("catalog/search", { query: "k3s" })).toMatchObject({ status: "error", errorCode: "RATE_LIMITED" });
    expect(await post("catalog/topics", {})).toMatchObject({ status: "ok" });
  });

  it("counts every call in a batch", async () => {
    const batch = Array.from({ length: 20 }, () => ({ function: "catalog/search", data: { query: "k3s" } }));
    const first = (await post("api", batch)) as Envelope[];
    expect(first.every((answer) => answer.status === "ok")).toBe(true);
    const second = (await post("api", batch)) as Envelope[];
    expect(second.filter((answer) => answer.status === "ok")).toHaveLength(10);
    expect(second.filter((answer) => answer.status === "error" && answer.errorCode === "RATE_LIMITED")).toHaveLength(10);
  });
});

describe("spend", () => {
  const budget = { perClient: 2, total: 3 };

  it("keeps each client to its share and everyone to the total, for a minute", () => {
    expect([spend("f", "a", budget, 0), spend("f", "a", budget, 1), spend("f", "a", budget, 2)]).toEqual([true, true, false]);
    expect([spend("f", "b", budget, 3), spend("f", "c", budget, 4)]).toEqual([true, false]);
    expect(spend("g", "a", budget, 5)).toBe(true);
    expect(spend("f", "a", budget, 60_000)).toBe(true);
  });
});
