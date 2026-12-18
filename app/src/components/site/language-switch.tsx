"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { LOCALE_COOKIE, LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import { Flag } from "./flag";
import { SiteIcon } from "./icons";
import styles from "./language-switch.module.css";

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

/**
 * The desktop header's language picker (18.12): the current language's flag with a small arrow; a tap opens a short
 * list of the languages, each with its flag and its own name. A tap outside, Escape or leaving it with Tab closes it.
 * On a phone the header has a flag button and a sheet instead (header-phone.tsx).
 */
export function LanguageSwitch({ locale, label }: { locale: Locale; label: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const change = useSwitchLocale();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div
      ref={wrap}
      className={styles.wrap}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        className={styles.button}
        aria-label={`${label}: ${LOCALE_NAMES[locale]}`}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
      >
        <Flag locale={locale} />
        <SiteIcon name="down" size={16} className={styles.arrow} />
      </button>
      {open && (
        <ul id={listId} className={styles.list} aria-label={label}>
          {LOCALES.map((l) => (
            <li key={l}>
              <button
                type="button"
                lang={l}
                className={styles.option}
                aria-current={l === locale ? "true" : undefined}
                onClick={() => {
                  setOpen(false);
                  if (l !== locale) change(l);
                }}
              >
                <Flag locale={l} />
                <span>{LOCALE_NAMES[l]}</span>
                {l === locale && <SiteIcon name="check" size={18} className={styles.check} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
