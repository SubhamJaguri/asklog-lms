import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq, like, or } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { applyAdminEmails, authRouter, webCors } from "../src/auth/index.js";
import { getSessionUser, requireAdmin, requireUser } from "../src/auth/session.js";
import type { AnyApiFunction } from "../src/core/types.js";
import { unsentSignInEmails } from "../src/auth/email.js";
import { db } from "../src/db/client.js";
import { users, verifications } from "../src/db/schema.js";
import { useTestDatabase } from "./helpers/database.js";

const WEB = "http://localhost:5020";

process.env.GITHUB_CLIENT_ID = "gh-id";
process.env.GITHUB_CLIENT_SECRET = "gh-secret";
process.env.ADMIN_EMAILS = "Streamer@Example.com";

useTestDatabase();

let server: Server;
let base: string;

/** Functions that answer who they ran for, to check the function routes see the session. */
const callerSchema = z.object({ id: z.string(), role: z.string() });
const testFunctions: AnyApiFunction[] = [
  {
    name: "test/caller",
    inputSchema: z.object({}),
    outputSchema: callerSchema,
    run: async (_input, { caller }) => ({ id: caller.id, role: caller.role }),
  },
  {
    name: "test/admin-only",
    auth: "admin",
    inputSchema: z.object({}),
    outputSchema: callerSchema,
    run: async (_input, { caller }) => ({ id: caller.id, role: caller.role }),
  },
];

beforeAll(async () => {
  // Composed as server.ts composes it.
  const app = createApp({ functions: testFunctions, resolveCaller: getSessionUser, before: [webCors(), authRouter()] });
  app.get("/me", requireUser, (_req, res) => {
    res.json(res.locals.user);
  });
  app.get("/admin-only", requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

// Each request comes from its own address unless it names one, so the
// per-address limit only applies where a test means it to.
let nextIp = 1;
function call(path: string, init: RequestInit & { ip?: string } = {}) {
  return fetch(base + path, {
    redirect: "manual",
    ...init,
    headers: { origin: WEB, "x-real-ip": init.ip ?? `10.0.${Math.floor(nextIp / 250)}.${nextIp++ % 250}`, ...init.headers },
  });
}

function requestLink(email: string, { ip, callbackURL = `${WEB}/courses/postgres` }: { ip?: string; callbackURL?: string } = {}) {
  return call("/auth/sign-in/magic-link", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, callbackURL, errorCallbackURL: `${WEB}/sign-in` }),
    ip,
  });
}

function linkFor(email: string): URL {
  const sent = unsentSignInEmails.filter((m) => m.to.toLowerCase() === email.toLowerCase()).at(-1);
  if (!sent) throw new Error(`no sign-in email to ${email}`);
  return new URL(sent.url);
}

function cookieHeader(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

/** Signs in with an emailed link and returns the session cookie. */
async function signIn(email: string): Promise<string> {
  expect((await requestLink(email)).status).toBe(200);
  const link = linkFor(email);
  return cookieHeader(await call(link.pathname + link.search));
}

describe("sign-in by email", () => {
  it("signs in and returns to where the learner started", async () => {
    expect((await requestLink("Learner@Example.com")).status).toBe(200);
    const link = linkFor("learner@example.com");
    expect(link.pathname).toBe("/auth/magic-link/verify");

    const verified = await call(link.pathname + link.search);
    expect(verified.status).toBe(302);
    expect(verified.headers.get("location")).toBe(`${WEB}/courses/postgres`);
    const setCookie = verified.headers.getSetCookie().join("\n");
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);

    const cookie = cookieHeader(verified);
    const session = (await (await call("/auth/get-session", { headers: { cookie } })).json()) as {
      user: { email: string; emailVerified: boolean };
    };
    expect(session.user.email).toBe("learner@example.com");
    expect(session.user.emailVerified).toBe(true);

    const me = await call("/me", { headers: { cookie } });
    expect(await me.json()).toMatchObject({ email: "learner@example.com", role: "learner" });
  });

  it("lets each link work once", async () => {
    await signIn("once@example.com");
    const link = linkFor("once@example.com");
    const again = await call(link.pathname + link.search);
    expect(again.status).toBe(302);
    expect(again.headers.get("location")).toMatch(/^http:\/\/localhost:5020\/sign-in\?error=/);
  });

  it("stores only a hash of the token", async () => {
    await requestLink("hash@example.com");
    const token = linkFor("hash@example.com").searchParams.get("token")!;
    const rows = await db()
      .select()
      .from(verifications)
      .where(or(eq(verifications.identifier, token), like(verifications.value, `%${token}%`)));
    expect(rows).toHaveLength(0);
  });

  it("refuses to send the learner back to another site", async () => {
    const sent = await requestLink("phish@example.com", { callbackURL: "https://evil.example/steal" });
    expect(sent.status).toBe(403);
    expect(unsentSignInEmails.some((m) => m.to === "phish@example.com")).toBe(false);
  });

  it("refuses requests from another origin", async () => {
    const sent = await call("/auth/sign-in/magic-link", {
      method: "POST",
      headers: { origin: "https://evil.example", "content-type": "application/json" },
      body: JSON.stringify({ email: "x@example.com", callbackURL: WEB }),
    });
    expect(sent.status).toBe(403);
  });

  it("limits sign-in emails per address", async () => {
    for (let i = 0; i < 3; i++) expect((await requestLink("flood@example.com")).status).toBe(200);
    expect((await requestLink("FLOOD@example.com")).status).toBe(429);
    expect(unsentSignInEmails.filter((m) => m.to === "flood@example.com")).toHaveLength(3);
  });

  it("limits sign-in emails per client", async () => {
    for (let i = 0; i < 5; i++) expect((await requestLink(`ip${i}@example.com`, { ip: "10.9.9.9" })).status).toBe(200);
    const blocked = await requestLink("ip5@example.com", { ip: "10.9.9.9" });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("x-retry-after")).toBeTruthy();
  });
});

describe("sessions and guards", () => {
  it("answers 401 without a session", async () => {
    expect(await (await call("/me")).json()).toEqual({ error: "sign_in_required" });
    expect((await call("/admin-only")).status).toBe(401);
  });

  it("signs out", async () => {
    const cookie = await signIn("leaving@example.com");
    const out = await call("/auth/sign-out", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: "{}",
    });
    expect(out.status).toBe(200);
    expect((await call("/me", { headers: { cookie } })).status).toBe(401);
  });

  it("never takes the role from the learner", async () => {
    await call("/auth/sign-in/magic-link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "sneaky@example.com", callbackURL: WEB, role: "admin" }),
    });
    const link = linkFor("sneaky@example.com");
    const cookie = cookieHeader(await call(link.pathname + link.search));
    expect(await (await call("/me", { headers: { cookie } })).json()).toMatchObject({ role: "learner" });
    expect(await (await call("/admin-only", { headers: { cookie } })).json()).toEqual({ error: "forbidden" });
  });

  it("makes ADMIN_EMAILS admins when they sign up", async () => {
    const cookie = await signIn("streamer@example.com");
    expect(await (await call("/me", { headers: { cookie } })).json()).toMatchObject({ role: "admin" });
    expect((await call("/admin-only", { headers: { cookie } })).status).toBe(200);
  });

  it("applies ADMIN_EMAILS to existing accounts at start-up", async () => {
    await signIn("former@example.com");
    await db().update(users).set({ role: "admin" }).where(eq(users.email, "former@example.com"));
    await db().update(users).set({ role: "learner" }).where(eq(users.email, "streamer@example.com"));
    await applyAdminEmails();
    const roles = Object.fromEntries(
      (await db().select({ email: users.email, role: users.role }).from(users)).map((u) => [u.email, u.role]),
    );
    expect(roles["former@example.com"]).toBe("learner");
    expect(roles["streamer@example.com"]).toBe("admin");
  });
});

describe("api functions", () => {
  function callFunction(name: string, cookie?: string) {
    return call(`/${name}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: "{}",
    });
  }

  it("run for the signed-in account", async () => {
    expect(await (await callFunction("test/caller")).json()).toMatchObject({ errorCode: "UNAUTHENTICATED" });
    const cookie = await signIn("caller@example.com");
    const [user] = await db().select({ id: users.id }).from(users).where(eq(users.email, "caller@example.com"));
    expect(await (await callFunction("test/caller", cookie)).json()).toEqual({
      status: "ok",
      output: { id: user!.id, role: "learner" },
    });
    expect(await (await callFunction("test/admin-only", cookie)).json()).toMatchObject({ errorCode: "FORBIDDEN" });
  });

  it("run as admin for ADMIN_EMAILS", async () => {
    const cookie = await signIn("streamer@example.com");
    expect(await (await callFunction("test/admin-only", cookie)).json()).toMatchObject({
      status: "ok",
      output: { role: "admin" },
    });
  });

  it("take credentialed calls from the web app", async () => {
    const preflight = await call("/test/caller", {
      method: "OPTIONS",
      headers: { "access-control-request-method": "POST", "access-control-request-headers": "content-type" },
    });
    expect(preflight.headers.get("access-control-allow-origin")).toBe(WEB);
    expect(preflight.headers.get("access-control-allow-credentials")).toBe("true");
  });
});

describe("GitHub and CORS", () => {
  it("starts GitHub sign-in with the api's callback URL", async () => {
    const response = await call("/auth/sign-in/social", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider: "github", callbackURL: `${WEB}/courses/postgres` }),
    });
    expect(response.status).toBe(200);
    const authorize = new URL(((await response.json()) as { url: string }).url);
    expect(authorize.origin + authorize.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(authorize.searchParams.get("redirect_uri")).toBe("http://localhost:5021/auth/callback/github");
    expect(authorize.searchParams.get("client_id")).toBe("gh-id");
  });

  it("lets the web app, and only it, call with credentials", async () => {
    const allowed = await call("/auth/get-session", {
      method: "OPTIONS",
      headers: { "access-control-request-method": "GET" },
    });
    expect(allowed.headers.get("access-control-allow-origin")).toBe(WEB);
    expect(allowed.headers.get("access-control-allow-credentials")).toBe("true");

    const other = await call("/auth/get-session", {
      method: "OPTIONS",
      headers: { origin: "https://evil.example", "access-control-request-method": "GET" },
    });
    expect(other.headers.get("access-control-allow-origin")).not.toBe("https://evil.example");
  });
});
