import type { Metadata } from "next";
import { Suspense } from "react";
import { SignIn } from "./SignIn";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  // SignIn reads the query string, which a static export only has in the browser.
  return (
    <Suspense>
      <SignIn />
    </Suspense>
  );
}
