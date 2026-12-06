import { Suspense } from "react";
import { Topic } from "@/components/Topic";

export default function Page() {
  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense>
      <Topic />
    </Suspense>
  );
}
