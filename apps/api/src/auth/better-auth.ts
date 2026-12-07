/**
 * Sign-in for learners: GitHub, Google, or a link sent by email, through
 * better-auth on the tables in ../db/schema.ts. Sessions reach the browser as
 * an HttpOnly cookie on the api's own host (learn-api.asklog.ai). The web
 * (learn.asklog.ai) is the same site, so the browser sends that cookie on its
 * credentialed requests to the api.
 */
import { createHash, randomUUID } from "node:crypto";
import { AUTH_BASE_PATH, SIGN_IN_LINK_MINUTES, USER_ROLES } from "@asklog-lms/contracts";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { magicLink } from "better-auth/plugins/magic-link";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { accounts, rateLimits, sessions, users, verifications } from "../db/schema.js";
import type { AuthConfig } from "./config.js";
import type { SendSignInEmail } from "./email.js";

const MAGIC_LINK_PATH = "/sign-in/magic-link";
// Sign-in emails, per client address and per recipient: enough to retry a
// typo or a slow inbox, too few to use the api to flood someone's mailbox.
const MAGIC_LINK_WINDOW_SECONDS = 10 * 60;
const MAGIC_LINKS_PER_IP = 5;
const MAGIC_LINKS_PER_EMAIL = 3;

/**
 * Counts one sign-in email to `email` in the shared `rate_limits` table and
 * says whether it is allowed. One statement, so concurrent requests on any api
 * replica cannot both pass. The key holds a hash, never the address itself.
 */
async function consumeEmailQuota(db: Db, email: string): Promise<boolean> {
  const key = `magic-link-email:${createHash("sha256").update(email.trim().toLowerCase()).digest("hex")}`;
  const now = Date.now();
  const windowStart = now - MAGIC_LINK_WINDOW_SECONDS * 1000;
  // last_request holds when the window began; better-auth prunes rows older
  // than its longest window, which includes this one (customRules below).
  const [row] = await db
    .insert(rateLimits)
    .values({ id: randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.lastRequest} < ${windowStart} then 1 else ${rateLimits.count} + 1 end`,
        lastRequest: sql`case when ${rateLimits.lastRequest} < ${windowStart} then ${now} else ${rateLimits.lastRequest} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? Infinity) <= MAGIC_LINKS_PER_EMAIL;
}

/** Makes the configured addresses admins and every other admin a learner again. */
export async function syncAdmins(db: Db, adminEmails: string[]): Promise<void> {
  await db
    .update(users)
    .set({ role: "learner" })
    .where(adminEmails.length ? and(eq(users.role, "admin"), notInArray(users.email, adminEmails)) : eq(users.role, "admin"));
  if (adminEmails.length) {
    await db.update(users).set({ role: "admin" }).where(and(eq(users.role, "learner"), inArray(users.email, adminEmails)));
  }
}

export function createAuth(config: AuthConfig & { authSecret: string }, db: Db, sendSignInEmail: SendSignInEmail | null) {
  const socialProviders = {
    ...(config.github && { github: config.github }),
    ...(config.google && { google: config.google }),
  };

  return betterAuth({
    appName: "asklog learn",
    baseURL: config.apiUrl,
    basePath: AUTH_BASE_PATH,
    secret: config.authSecret,
    trustedOrigins: [config.webUrl],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: users, session: sessions, account: accounts, verification: verifications, rateLimit: rateLimits },
    }),
    user: {
      // Set from ADMIN_EMAILS only (syncAdmins and the hook below), never from a request.
      additionalFields: {
        role: { type: [...USER_ROLES], required: false, defaultValue: "learner", input: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, role: config.adminEmails.includes(user.email.toLowerCase()) ? "admin" : "learner" },
          }),
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    account: {
      // The api never calls GitHub or Google on a learner's behalf; tokens are
      // kept only because the library stores them, and encrypted at rest.
      encryptOAuthTokens: true,
      // GitHub and Google both verify the address they report, so signing in
      // with either, or with an emailed link, lands on the same account.
      accountLinking: { enabled: true, trustedProviders: ["github", "google"] },
    },
    socialProviders,
    plugins: sendSignInEmail
      ? [
          magicLink({
            expiresIn: SIGN_IN_LINK_MINUTES * 60,
            storeToken: "hashed",
            sendMagicLink: ({ email, url }) => sendSignInEmail({ to: email, url }),
          }),
        ]
      : [],
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        [MAGIC_LINK_PATH]: { window: MAGIC_LINK_WINDOW_SECONDS, max: MAGIC_LINKS_PER_IP },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== MAGIC_LINK_PATH || typeof ctx.body?.email !== "string") return;
        if (!(await consumeEmailQuota(db, ctx.body.email))) {
          throw new APIError("TOO_MANY_REQUESTS", {
            message: "Too many sign-in emails for this address. Try again in a few minutes.",
          });
        }
      }),
    },
    // OAuth failures without their own errorCallbackURL land on the web's
    // sign-in page, which explains them.
    onAPIError: { errorURL: `${config.webUrl}/sign-in` },
    advanced: {
      // Traefik sets X-Real-Ip to the address it received the request from and
      // overwrites any value the client sent.
      ipAddress: { ipAddressHeaders: ["x-real-ip"] },
      // better-auth skips its origin and callback URL checks under
      // NODE_ENV=test; keep them on everywhere, so tests see production.
      disableOriginCheck: false,
      useSecureCookies: config.apiUrl.startsWith("https://"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
    },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
