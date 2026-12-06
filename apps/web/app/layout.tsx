import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "@fontsource-variable/space-grotesk";
import "@/styles/globals.css";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { TabBar } from "@/components/site/TabBar";

export const metadata: Metadata = {
  title: { default: "asklog learn", template: "%s · asklog learn" },
  description: "Search any topic and land on the exact minute of a live stream where it is taught.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#171a1d" },
  ],
};

/** Applies a saved theme choice before first paint; otherwise the system decides. */
const THEME_SCRIPT = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Script id="theme" strategy="beforeInteractive">
          {THEME_SCRIPT}
        </Script>
        <SiteHeader />
        {children}
        <TabBar />
      </body>
    </html>
  );
}
