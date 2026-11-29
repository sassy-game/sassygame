import { Onest, Yeseva_One } from "next/font/google";

/** Headings, world names and the text on cards: a voluptuous high-contrast display serif (Latin incl. š/ž, Cyrillic). */
export const display = Yeseva_One({ weight: "400", subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-display", display: "swap" });

/** Everything else: interface, body text. */
export const sans = Onest({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-sans", display: "swap" });

export const fontVars = `${display.variable} ${sans.variable}`;
