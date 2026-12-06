import type { Metadata } from "next";
import { Suspense } from "react";
import { Search } from "@/components/Search";

export const metadata: Metadata = { title: "Search" };

export default function Page() {
  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense>
      <Search />
    </Suspense>
  );
}
