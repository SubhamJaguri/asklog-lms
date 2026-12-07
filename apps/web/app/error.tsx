"use client";

import { useEffect } from "react";
import { StatusButton, StatusPage } from "@/components/StatusPage";

/** A page that broke while drawing: say it is on us, and offer a retry. */
export default function PageError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusPage
      code="Error"
      title="This page did not load"
      action={<StatusButton onClick={reset}>Try again</StatusButton>}
    >
      <p>That is on us, not you. Try again in a moment; search and topics may still work.</p>
    </StatusPage>
  );
}
