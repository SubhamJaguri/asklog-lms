import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** The api, which owns sign-in. Set NEXT_PUBLIC_API_URL to point a build elsewhere. */
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "production" ? "https://learn-api.asklog.ai" : "http://localhost:5021");

// The session is an HttpOnly cookie on the api's host; the browser sends it
// because the site and the api are the same site and every call includes
// credentials.
export const authClient = createAuthClient({
  baseURL: `${API_URL}/auth`,
  fetchOptions: { credentials: "include" },
  plugins: [magicLinkClient()],
});

export type SessionUser = typeof authClient.$Infer.Session.user;

/** The signed-in learner, `null` when signed out, `undefined` while it loads. */
export function useUser(): SessionUser | null | undefined {
  const { data, isPending } = authClient.useSession();
  if (isPending) return undefined;
  return data?.user ?? null;
}

/**
 * Where to go after signing in, from a `next` parameter. Only a path on this
 * site counts, so a crafted link cannot send the learner elsewhere.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
}

/** The sign-in page, returning to `next` afterwards. */
export function signInHref(next: string, intent?: SignInIntent): string {
  const params = new URLSearchParams({ next: safeNext(next) });
  if (intent) params.set("intent", intent);
  return `/sign-in?${params}`;
}

/** What the learner was doing when sign-in was asked for; it sets the page's heading. */
export type SignInIntent = "start-course" | "mark-done";

export async function signOut(): Promise<void> {
  await authClient.signOut();
}
