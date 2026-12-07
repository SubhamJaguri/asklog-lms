"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { signInHref, useUser, type SessionUser, type SignInIntent } from "@/lib/auth";

interface RequireSignInProps {
  /** Rendered with the signed-in learner. */
  children: (user: SessionUser) => ReactNode;
  /** Shown while the session loads (and for the moment before a redirect). */
  fallback?: ReactNode;
  intent?: SignInIntent;
}

/**
 * Renders its children only for a signed-in learner; anyone else goes to the
 * sign-in page and comes back here afterwards. The api checks every request
 * on its own, so this guards the experience, not the data.
 */
export function RequireSignIn({ children, fallback = null, intent }: RequireSignInProps) {
  const user = useUser();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (user === null) {
      router.replace(signInHref(path + window.location.search, intent));
    }
  }, [user, router, path, intent]);

  return user ? children(user) : fallback;
}
