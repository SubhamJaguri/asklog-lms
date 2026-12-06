import type { Metadata } from "next";
import { Topics } from "@/components/Topics";

export const metadata: Metadata = { title: "Topics" };

export default function Page() {
  return <Topics />;
}
