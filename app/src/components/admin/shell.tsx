"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { QuietResult } from "@/app/admin/_lib/action";
import { Mark } from "@/components/brand/logo";
import type { Hit } from "@/domain/admin/search";
import { CommandSearch } from "./command-search";
import { Icon, type IconName } from "./icons";
import { SaveBanner, SaveHubProvider, SaveStatus } from "./save-hub";
import { useSheetDrag } from "./sheet-drag";
import styles from "./admin.module.css";

// The frame around every admin screen ("the desk"): the sidebar (desktop), the top bar with the breadcrumbs, the one
// save status and search everywhere, and on a phone four tabs at the bottom with "Veel" for the rest.

export type NavCounts = { packs: number; posts: number; stuckOrders: number; withdrawals: number };
export type Theme = "auto" | "light" | "night";
type Crumb = { href: string; label: string };

type Section = {
  href: string;
  label: string;
  icon: IconName;
  group?: string;
  count?: keyof NavCounts;
  /** The count waits for the owner: it is lit, and this says what it means. */
  hot?: string;
  /** The word under the icon in the tablet rail, where the full name does not fit. */
  short?: string;
};

const SECTIONS: Section[] = [
  { href: "/admin", label: "Ülevaade", icon: "grid" },
  { href: "/admin/packs", label: "Pakid", icon: "packs", group: "Sisu", count: "packs" },
  { href: "/admin/posts", label: "Blogi", icon: "doc", group: "Sisu", count: "posts" },
  { href: "/admin/pages", label: "Lehed", icon: "page", group: "Sisu" },
  { href: "/admin/photos", label: "Pildid", icon: "image", group: "Sisu" },
  { href: "/admin/orders", label: "Tellimused", icon: "receipt", group: "Müük", count: "stuckOrders", hot: "Ootel üle 30 minuti" },
  { href: "/admin/withdrawals", label: "Taganemised", icon: "undo", group: "Müük", short: "Taganes", count: "withdrawals", hot: "Ootab sinu vastust" },
  { href: "/admin/codes", label: "Sooduskoodid", icon: "tag", group: "Müük", short: "Koodid" },
  { href: "/admin/gift-cards", label: "Kinkekaardid", icon: "gift", group: "Müük" },
  { href: "/admin/mails", label: "Kirjad", icon: "mail", group: "Müük" },
  { href: "/admin/creators", label: "Loojad", icon: "link", group: "Müük" },
  { href: "/admin/users", label: "Kasutajad", icon: "users", group: "Inimesed" },
];
const PHONE_TABS = ["/admin", "/admin/packs", "/admin/orders"];
const JUMPS = SECTIONS.map(({ href, label, icon }) => ({ href, label, icon }));

const sectionOf = (path: string) =>
  [...SECTIONS].sort((a, b) => b.href.length - a.href.length).find((s) => (s.href === "/admin" ? path === "/admin" : path === s.href || path.startsWith(`${s.href}/`))) ??
  SECTIONS[0];

// ------------------------------------------------------------ breadcrumbs, set by each page's head

const CrumbCtx = createContext<{ trail: Crumb[]; title?: string; set: (trail: Crumb[], title?: string) => void } | null>(null);

/** Rendered by PageHead: tells the top bar where this page sits. */
export function SetCrumbs({ trail, title }: { trail: Crumb[]; title?: string }) {
  const ctx = useContext(CrumbCtx);
  const path = usePathname();
  const key = JSON.stringify([path, trail, title]);
  useEffect(() => {
    ctx?.set(trail, title);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` holds trail and title
  }, [key]);
  return null;
}

// ------------------------------------------------------------ the top bar's own slot (phone)

const BarSlotCtx = createContext<HTMLElement | null>(null);

/**
 * Puts its children at the right end of the top bar on a phone: a list's "+", an editor's "…" menu (phone-pass 3). On
 * a wider screen the slot is hidden and the page shows the same action in its own head.
 */
export function BarAction({ children }: { children: ReactNode }) {
  const slot = useContext(BarSlotCtx);
  return slot ? createPortal(children, slot) : null;
}

// ------------------------------------------------------------ theme

const THEME_COOKIE = "sg-admin-theme";

function ThemeSwitch({ theme, onChange }: { theme: Theme; onChange: (t: Theme) => void }) {
  const opts: [Theme, string][] = [
    ["auto", "Auto"],
    ["light", "Hele"],
    ["night", "Tume"],
  ];
  return (
    <span className={styles.seg} role="group" aria-label="Teema">
      {opts.map(([value, label]) => (
        <button key={value} type="button" aria-pressed={theme === value} onClick={() => onChange(value)}>
          {label}
        </button>
      ))}
    </span>
  );
}

function useTheme(initial: Theme) {
  const [theme, setTheme] = useState<Theme>(initial);
  const change = (t: Theme) => {
    setTheme(t);
    if (t === "auto") delete document.body.dataset.theme;
    else document.body.dataset.theme = t;
    // no cookie means night, so "Auto" is remembered too
    document.cookie = `${THEME_COOKIE}=${t}; path=/admin; max-age=31536000; samesite=lax`;
  };
  return [theme, change] as const;
}

// ------------------------------------------------------------ the shell

export function AdminShell({
  email,
  counts,
  theme: initialTheme,
  search,
  children,
}: {
  email: string;
  counts: NavCounts;
  theme: Theme;
  search: (q: string) => Promise<QuietResult<Hit[]>>;
  children: ReactNode;
}) {
  const path = usePathname();
  const section = sectionOf(path);
  const [crumbs, setCrumbs] = useState<{ path: string; trail: Crumb[]; title?: string }>({ path: "", trail: [] });
  const [theme, setTheme] = useTheme(initialTheme);
  const [moreOpen, setMoreOpen] = useState(false);
  const [slot, setSlot] = useState<HTMLSpanElement | null>(null);

  // crumbs belong to the page that set them: another page shows its section until its own head says more
  const own = crumbs.path === path ? crumbs : { trail: [], title: undefined };
  const trail = own.trail.filter((c) => c.href !== section.href);
  const deep = path !== section.href;
  const back = deep ? (trail.at(-1)?.href ?? section.href) : null;
  const phoneTitle = (deep && own.title) || section.label;

  const ctx = { trail: own.trail, title: own.title, set: (t: Crumb[], title?: string) => setCrumbs({ path, trail: t, title }) };
  const current = (href: string) => sectionOf(path).href === href;

  return (
    <SaveHubProvider>
      <CrumbCtx.Provider value={ctx}>
        <BarSlotCtx.Provider value={slot}>
          <div className={styles.shell}>
            <aside className={styles.side} aria-label="Haldus">
              <Link href="/admin" className={styles.brand} aria-label="SASSYGAME haldus">
                <Mark size={20} className={styles.brandMark} />
                <span className={styles.brandWord}>
                  <b>sassy</b>game
                </span>
                <small>Haldus</small>
              </Link>
              <nav className={styles.nav}>
                {SECTIONS.map((s, i) => (
                  <div key={s.href} className={styles.navItem}>
                    {s.group && s.group !== SECTIONS[i - 1]?.group ? <h3 className={styles.navGroup}>{s.group}</h3> : null}
                    <Link href={s.href} aria-current={current(s.href) ? "page" : undefined} title={s.label}>
                      <Icon name={s.icon} />
                      <span className={styles.navLabel}>{s.label}</span>
                      {s.short ? <span className={styles.navShort}>{s.short}</span> : null}
                      {s.count && counts[s.count] > 0 ? (
                        <em data-hot={s.hot ? "" : undefined} title={s.hot}>
                          {counts[s.count]}
                        </em>
                      ) : null}
                    </Link>
                  </div>
                ))}
              </nav>
              <div className={styles.sideFoot}>
                <ThemeSwitch theme={theme} onChange={setTheme} />
                <span className={styles.sideEmail}>{email}</span>
                <Link href="/et">
                  <Icon name="home" size={16} />
                  <span className={styles.navLabel}>Avalehele</span>
                </Link>
              </div>
            </aside>

            <div className={styles.main}>
              <header className={styles.bar}>
                {back ? (
                  <Link href={back} className={styles.barBack} aria-label="Tagasi">
                    <Icon name="left" size={20} />
                  </Link>
                ) : null}
                <nav className={styles.crumbs} aria-label="Asukoht">
                  {deep ? <Link href={section.href}>{section.label}</Link> : <b>{section.label}</b>}
                  {trail.map((c) => (
                    <span key={c.href} className={styles.crumbPart}>
                      <Icon name="right" size={14} />
                      <Link href={c.href}>{c.label}</Link>
                    </span>
                  ))}
                  {deep && own.title ? (
                    <span className={styles.crumbPart}>
                      <Icon name="right" size={14} />
                      <b>{own.title}</b>
                    </span>
                  ) : null}
                </nav>
                <b className={styles.barTitle}>{phoneTitle}</b>
                <span className={styles.barSpace} />
                <SaveStatus />
                <CommandSearch search={search} jumps={JUMPS} />
                <span ref={setSlot} className={styles.barSlot} />
              </header>
              <SaveBanner />
              <main className={styles.page}>{children}</main>
            </div>

            <nav className={styles.phoneTabs} aria-label="Haldus">
              {PHONE_TABS.map((href) => {
                const s = SECTIONS.find((x) => x.href === href)!;
                return (
                  <Link key={href} href={href} aria-current={current(href) ? "page" : undefined}>
                    <Icon name={s.icon} size={22} />
                    <span>{s.label}</span>
                    {s.count && counts[s.count] > 0 && s.hot ? <em>{counts[s.count]}</em> : null}
                  </Link>
                );
              })}
              <button type="button" aria-haspopup="dialog" aria-expanded={moreOpen} data-current={!PHONE_TABS.includes(section.href) || undefined} onClick={() => setMoreOpen(true)}>
                <Icon name="more" size={22} />
                <span>Veel</span>
              </button>
            </nav>
            <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} current={section.href} counts={counts} theme={theme} onTheme={setTheme} email={email} />
          </div>
        </BarSlotCtx.Provider>
      </CrumbCtx.Provider>
    </SaveHubProvider>
  );
}

/**
 * Signs out (POST /api/auth/logout, same origin) and goes to the site with a full load, so nothing keeps the session;
 * it replaces the admin in the history, as "back" could only lead to the sign-in page.
 */
async function signOut() {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
  window.location.replace("/et");
}

function MoreSheet({
  open,
  onClose,
  current,
  counts,
  theme,
  onTheme,
  email,
}: {
  open: boolean;
  onClose: () => void;
  current: string;
  counts: NavCounts;
  theme: Theme;
  onTheme: (t: Theme) => void;
  email: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useSheetDrag(ref, onClose);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={`${styles.sheet} ${styles.moreSheet}`}
      aria-label="Veel"
      onClose={onClose}
      onClick={(e) => {
        // a tap on the backdrop (the dialog itself, outside its content) closes it
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.sheetBody}>
        <div className={styles.grabZone} {...drag}>
          <span className={styles.grab} aria-hidden="true" />
        </div>
        <nav className={styles.sheetNav}>
          {SECTIONS.filter((s) => !PHONE_TABS.includes(s.href)).map((s) => (
            <Link key={s.href} href={s.href} aria-current={current === s.href ? "page" : undefined} onClick={onClose}>
              <Icon name={s.icon} size={20} />
              {s.label}
              {s.count && counts[s.count] > 0 ? <em>{counts[s.count]}</em> : null}
            </Link>
          ))}
        </nav>
        <div className={styles.sheetFoot}>
          <span className={styles.lbl}>Teema</span>
          <ThemeSwitch theme={theme} onChange={onTheme} />
        </div>
        <span className={styles.sideEmail}>{email}</span>
        <div className={styles.sheetButtons}>
          <Link href="/et" className="sg-btn sg-btn--ghost" onClick={onClose}>
            <Icon name="home" size={18} />
            Ava sait
          </Link>
          <button type="button" className="sg-btn sg-btn--ghost" onClick={signOut}>
            Logi välja
          </button>
        </div>
      </div>
    </dialog>
  );
}
