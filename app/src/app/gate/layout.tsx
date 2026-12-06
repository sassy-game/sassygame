import type { Metadata } from "next";
import "../globals.css";
import { fontVars } from "../fonts";
import { siteOpenGraph } from "@/components/content/metadata";
import { getDict } from "@/i18n/dict";
import { serverEnv } from "@/server/env";

// While SITE_GATE is set, a chat app that fetches any shared address lands here, so the gate carries the link preview too.
export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(serverEnv().SITE_URL),
    title: "SASSYGAME",
    description: getDict("en").landing.meta.description,
    robots: { index: false, follow: false },
    openGraph: siteOpenGraph("en"),
  };
}

export default function GateLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVars}>
      <body>{children}</body>
    </html>
  );
}
