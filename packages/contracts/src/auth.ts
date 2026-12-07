/**
 * Sign-in (`/auth/*` on the api, served by better-auth) as the web and the
 * api's own routes see it. The session is an HttpOnly cookie on the api's
 * host; the web sends it with every credentialed request.
 */

import type { UserRole } from "./catalog.js";

/** Where the api serves sign-in. */
export const AUTH_BASE_PATH = "/auth";

export const AUTH_PROVIDERS = ["github", "google"] as const;
export type AuthProvider = (typeof AUTH_PROVIDERS)[number];

/** The signed-in account, as `/auth/get-session` returns it and route guards see it. */
export interface SessionUser {
  id: string;
  email: string;
  /** Empty for an account made from an emailed link. */
  name: string;
  image?: string | null;
  role: UserRole;
}

/** How long an emailed sign-in link works. */
export const SIGN_IN_LINK_MINUTES = 15;

/** What a learner was doing when sign-in was asked for; the sign-in page's heading follows it. */
export const SIGN_IN_INTENTS = ["start-course", "mark-done"] as const;
export type SignInIntent = (typeof SIGN_IN_INTENTS)[number];

/** The api's answer when a route needs a signed-in account (401) or an admin (403). */
export const AUTH_ERRORS = {
  signInRequired: "sign_in_required",
  forbidden: "forbidden",
  signInUnavailable: "sign_in_unavailable",
} as const;
