import type { Metadata } from "next";
import "../globals.css";
import { fontVars } from "../fonts";

export const metadata: Metadata = { title: "SASSYGAME", robots: { index: false, follow: false } };

export default function GateLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={fontVars}>
      <body>{children}</body>
    </html>
  );
}
