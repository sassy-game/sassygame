"use client";

import { useId } from "react";
import type { Locale } from "@/i18n/config";

/**
 * A language's flag as a small round badge (the language picker, 18.12: Estonia, the United Kingdom, Russia). The
 * flags' own colours are part of the picture, like a photo's, not the site's palette. Decorative: the control or the
 * name next to it says the language.
 */
export function Flag({ locale, size = 22, className }: { locale: Locale; size?: number; className?: string }) {
  const id = useId();
  const style = { borderRadius: "50%", flex: "none", boxShadow: "0 0 0 1px rgb(255 255 255 / 28%)" } as const;
  if (locale === "en") {
    // the Union Jack (its middle, cut square), with the red diagonals set off as on the real flag
    return (
      <svg className={className} viewBox="15 0 30 30" width={size} height={size} aria-hidden="true" focusable="false" style={style}>
        <clipPath id={`${id}t`}>
          <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
        </clipPath>
        <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id}t)`} stroke="#C8102E" strokeWidth="4" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
      </svg>
    );
  }
  const stripes = locale === "et" ? ["#0072CE", "#000", "#fff"] : ["#fff", "#0039A6", "#D52B1E"];
  return (
    <svg className={className} viewBox="0 0 30 30" width={size} height={size} aria-hidden="true" focusable="false" style={style}>
      {stripes.map((c, i) => (
        <rect key={c} x="0" y={i * 10} width="30" height="10" fill={c} />
      ))}
    </svg>
  );
}
