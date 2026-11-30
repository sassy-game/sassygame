"use client";

import { usePathname, useRouter } from "next/navigation";
import { LOCALE_COOKIE, LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";

/** Switches the language of the current page and remembers the choice (cookie read by src/proxy.ts). */
export function LanguageSwitch({ locale, label }: { locale: Locale; label: string }) {
  const router = useRouter();
  const pathname = usePathname();

  function change(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=${365 * 86_400}; samesite=lax`;
    const rest = pathname.split("/").slice(2).join("/");
    router.push(`/${next}${rest ? `/${rest}` : ""}${location.search}`);
  }

  return (
    <label style={{ display: "inline-flex" }}>
      <span className="sg-visually-hidden">{label}</span>
      <select
        className="sg-select"
        style={{ minHeight: 44, width: "auto", padding: "0.35rem 0.6rem", fontSize: "var(--t-sm)" }}
        value={locale}
        onChange={(e) => change(e.target.value as Locale)}
      >
        {LOCALES.map((l) => (
          <option key={l} value={l}>
            {l.toUpperCase()} · {LOCALE_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  );
}
