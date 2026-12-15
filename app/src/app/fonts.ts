import { Onest, Oswald } from "next/font/google";

/** Everything: interface, headings, body text (direction F). */
export const sans = Onest({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-sans", display: "swap" });

/** Pack and world titles set on photos, in capitals only (.sg-title). */
export const title = Oswald({ weight: "600", subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-title", display: "swap" });

export const fontVars = `${sans.variable} ${title.variable}`;
