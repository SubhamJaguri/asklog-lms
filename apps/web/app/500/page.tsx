import type { Metadata } from "next";
import { StatusPage } from "@/components/StatusPage";
import { pageMetadata } from "@/lib/pageMetadata";

export const metadata: Metadata = pageMetadata({ title: "Something went wrong", path: "/500", noindex: true });

/** Exported as 500.html; nginx serves it for any 5xx (deployment/docker/web.nginx.conf). */
export default function ServerError() {
  return (
    <StatusPage code="500" title="Something went wrong on our side">
      <p>That is on us, not you. Try again in a moment.</p>
    </StatusPage>
  );
}
