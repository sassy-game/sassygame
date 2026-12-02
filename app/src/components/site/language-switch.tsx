"use client";

import { usePathname, useRouter } from "next/navigation";
import { LOCALE_COOKIE, LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";

/** Opens the same page in another language and remembers the choice (cookie read by src/proxy.ts). */
export function useSwitchLocale() {
  const router = useRouter();
  const pathname = usePathname();
  return (next: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=${365 * 86_400}; samesite=lax`;
    const rest = pathname.split("/").slice(2).join("/");
    router.push(`/${next}${rest ? `/${rest}` : ""}${location.search}`);
  };
}

/** The desktop header's language select (on a phone the header has a language button and a sheet instead). */
export function LanguageSwitch({ locale, label, className }: { locale: Locale; label: string; className?: string }) {
  const change = useSwitchLocale();
  return (
    <label className={className} style={{ display: "inline-flex" }}>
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
