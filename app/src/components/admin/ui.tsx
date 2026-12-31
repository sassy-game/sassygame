import type { CSSProperties, ReactNode } from "react";
import { LOCALES } from "@/i18n/config";
import type { I18n } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { SetCrumbs } from "./shell";
import styles from "./admin.module.css";

// Small pieces the admin pages share (server components).

export { styles as ui };

export const euro = (cents: number) => formatPrice(cents, "et");

export type Tone = "ok" | "warn" | "bad" | "info" | "off";

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={styles.badge} data-tone={tone}>
      {children}
    </span>
  );
}

const CONTENT_STATUS: Record<"draft" | "published" | "archived", [Tone, string]> = {
  draft: ["warn", "Mustand"],
  published: ["ok", "Avaldatud"],
  archived: ["off", "Arhiivis"],
};
export const CONTENT_STATUS_LABEL = { draft: "Mustand", published: "Avaldatud", archived: "Arhiivis" } as const;

export function StatusBadge({ status }: { status: "draft" | "published" | "archived" }) {
  const [tone, label] = CONTENT_STATUS[status];
  return <Badge tone={tone}>{label}</Badge>;
}

const ORDER_TONE: Record<string, Tone> = { paid: "ok", pending: "warn", failed: "bad", cancelled: "off", refunded: "info" };
const ORDER_LABEL: Record<string, string> = { pending: "Ootel", paid: "Makstud", failed: "Ebaõnnestunud", cancelled: "Katkestatud", refunded: "Tagastatud" };

export function OrderBadge({ status }: { status: string }) {
  return <Badge tone={ORDER_TONE[status] ?? "off"}>{ORDER_LABEL[status] ?? status}</Badge>;
}

/** ET EN RU, lit for the languages that have text in every one of `values`. */
export function Langs({ values }: { values: I18n[] }) {
  return (
    <span className={styles.langs} aria-label="Keeled">
      {LOCALES.map((l) => {
        const on = values.length > 0 && values.every((v) => !!v[l]?.trim());
        return (
          <span key={l} className={styles.lang} data-on={on || undefined} title={on ? `${l.toUpperCase()} olemas` : `${l.toUpperCase()} puudub`}>
            {l.toUpperCase()}
          </span>
        );
      })}
    </span>
  );
}

/** ET EN RU as three small meters: how much of a pack (its cards) is written in each language (phone-pass 3.5). */
export function Meters({ done, total, unit = "kaardil" }: { done: Record<(typeof LOCALES)[number], number>; total: number; unit?: string }) {
  const say = LOCALES.map((l) => `${l.toUpperCase()} ${done[l]}/${total}`).join(", ");
  return (
    <span className={styles.meters} role="img" aria-label={`Tõlked (${unit}): ${say}`}>
      {LOCALES.map((l) => {
        const v = total ? done[l] / total : 0;
        return (
          <span key={l} className={styles.meter} data-part={v < 1 || undefined} title={`${l.toUpperCase()}: ${done[l]}/${total}`}>
            {l.toUpperCase()}
            <i style={{ "--v": `${Math.round(v * 100)}%` } as CSSProperties} />
          </span>
        );
      })}
    </span>
  );
}

/**
 * The head of a page: its title, a status tag and its actions. `crumb` (and `trail`, for deeper pages) go to the top bar's
 * breadcrumbs, together with the title when it is plain text.
 */
export function PageHead({
  title,
  crumb,
  trail,
  badge,
  lead,
  children,
}: {
  title: ReactNode;
  /** one plain sentence: what the page is for and what to tap */
  lead?: ReactNode;
  crumb?: { href: string; label: string };
  trail?: { href: string; label: string }[];
  badge?: ReactNode;
  children?: ReactNode;
}) {
  const crumbs = trail ?? (crumb ? [crumb] : []);
  return (
    <div>
      <SetCrumbs trail={crumbs} title={typeof title === "string" ? title : undefined} />
      <div className={styles.head}>
        <div className={styles.headTitle}>
          <h1>{title}</h1>
          {badge}
        </div>
        {children ? <div className={styles.actions}>{children}</div> : null}
      </div>
      {lead ? <p className={styles.lead}>{lead}</p> : null}
    </div>
  );
}

/** An e-mail address in a narrow column: when it needs two lines, it breaks before its @. */
export function Email({ children: address }: { children: string }) {
  const at = address.lastIndexOf("@");
  if (at < 1) return address;
  return (
    <>
      {address.slice(0, at)}
      <wbr />
      {address.slice(at)}
    </>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}
