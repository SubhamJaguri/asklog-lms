import type { ReactNode } from "react";

export const metadata = { title: "Asklog LMS" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
