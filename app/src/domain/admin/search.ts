import { asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Q } from "@/db/client";
import { cards, creators, discountCodes, orders, packs, pages, posts, users } from "@/db/schema";
import { LOCALES } from "@/i18n/config";
import { pick, type I18n } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { containsPattern, ORDER_STATUS_LABEL } from "./orders";
import { PAGE_KEYS, PAGE_LABEL, type PageKey } from "./pages";

// Search everywhere (docs/design/admin.md 3, `CommandSearch`): packs by title and address, card text, articles, the
// legal pages, orders by reference or e-mail, users by e-mail, codes and creators. A few hits per kind, each with the
// address that opens it (a row that opens in place gets its #anchor).

export const SEARCH_MIN = 2;
const PER_KIND = 5;

export type HitKind = "pack" | "card" | "post" | "page" | "order" | "user" | "code" | "creator";
export type Hit = { kind: HitKind; id: string; title: string; sub: string; href: string };

/** Any language of a translated column contains the pattern. */
const anyLang = (col: AnyPgColumn, pattern: string): SQL => sql`(${sql.join(
  LOCALES.map((l) => sql`coalesce(${col}->>${l}, '')`),
  sql` || ' ' || `,
)}) ilike ${pattern}`;

/** The words around the first place `q` is found in one of `texts`, ~70 characters. */
export function snippet(texts: string[], q: string, width = 70): string {
  const needle = q.toLowerCase();
  const text = texts.find((t) => t.toLowerCase().includes(needle)) ?? texts.find((t) => t.trim()) ?? "";
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= width) return flat;
  const at = Math.max(0, flat.toLowerCase().indexOf(needle));
  const start = Math.max(0, Math.min(at - Math.floor((width - needle.length) / 2), flat.length - width));
  return `${start > 0 ? "…" : ""}${flat.slice(start, start + width).trim()}${start + width < flat.length ? "…" : ""}`;
}

const texts = (...values: I18n[]) => values.flatMap((v) => LOCALES.map((l) => v[l] ?? "")).filter((t) => t.trim());
const STATUS: Record<string, string> = { draft: "Mustand", published: "Avaldatud", archived: "Arhiivis" };

export async function searchEverywhere(db: Q, raw: string): Promise<Hit[]> {
  const q = raw.trim().slice(0, 100);
  if (q.length < SEARCH_MIN) return [];
  const like = containsPattern(q);

  const [packRows, cardRows, postRows, pageRows, orderRows, userRows, codeRows, creatorRows] = await Promise.all([
    db
      .select({ id: packs.id, title: packs.title, slug: packs.slug, status: packs.status })
      .from(packs)
      .where(or(anyLang(packs.title, like), ilike(packs.slug, like)))
      .orderBy(asc(packs.position))
      .limit(PER_KIND),
    db
      .select({ id: cards.id, packId: cards.packId, body: cards.body, a: cards.optionA, b: cards.optionB, packTitle: packs.title })
      .from(cards)
      .innerJoin(packs, eq(packs.id, cards.packId))
      .where(or(anyLang(cards.body, like), anyLang(cards.optionA, like), anyLang(cards.optionB, like)))
      .orderBy(asc(packs.position), asc(cards.position))
      .limit(PER_KIND),
    db
      .select({ id: posts.id, title: posts.title, slug: posts.slug, status: posts.status })
      .from(posts)
      .where(or(anyLang(posts.title, like), ilike(posts.slug, like), ilike(posts.authorName, like)))
      .orderBy(desc(posts.updatedAt))
      .limit(PER_KIND),
    db.select({ key: pages.key, title: pages.title, body: pages.body }).from(pages).where(or(anyLang(pages.title, like), anyLang(pages.body, like))),
    db
      .select({ id: orders.id, reference: orders.reference, email: orders.email, status: orders.status, cents: orders.amountCents })
      .from(orders)
      .where(or(ilike(orders.email, like), ilike(orders.reference, like)))
      .orderBy(desc(orders.createdAt))
      .limit(PER_KIND),
    db.select({ id: users.id, email: users.email }).from(users).where(ilike(users.email, like)).orderBy(desc(users.createdAt)).limit(PER_KIND),
    db.select({ id: discountCodes.id, code: discountCodes.code, note: discountCodes.note }).from(discountCodes).where(or(ilike(discountCodes.code, like), ilike(discountCodes.note, like))).limit(PER_KIND),
    db.select({ id: creators.id, name: creators.name, slug: creators.slug }).from(creators).where(or(ilike(creators.name, like), ilike(creators.slug, like))).limit(PER_KIND),
  ]);

  const needle = q.toLowerCase();
  const pageHits = PAGE_KEYS.flatMap((key: PageKey) => {
    const row = pageRows.find((p) => p.key === key);
    if (!row && !PAGE_LABEL[key].toLowerCase().includes(needle)) return [];
    const sub = row ? snippet(texts(row.title, row.body), q) : "Õiguslik leht";
    return [{ kind: "page" as const, id: key, title: PAGE_LABEL[key], sub, href: `/admin/pages/${key}` }];
  });

  return [
    ...packRows.map((p) => ({ kind: "pack" as const, id: p.id, title: pick(p.title, "et") || "Nimetu pakk", sub: `/${p.slug} · ${STATUS[p.status]}`, href: `/admin/packs/${p.id}` })),
    ...cardRows.map((c) => ({
      kind: "card" as const,
      id: c.id,
      title: snippet(texts(c.body, c.a, c.b), q),
      sub: pick(c.packTitle, "et") || "Nimetu pakk",
      href: `/admin/packs/${c.packId}#kaart-${c.id}`,
    })),
    ...postRows.map((p) => ({ kind: "post" as const, id: p.id, title: pick(p.title, "et") || "Nimetu artikkel", sub: `/journal/${p.slug} · ${STATUS[p.status]}`, href: `/admin/posts/${p.id}` })),
    ...pageHits,
    ...orderRows.map((o) => ({
      kind: "order" as const,
      id: o.id,
      title: o.email,
      sub: `${o.reference} · ${formatPrice(o.cents, "et")} · ${ORDER_STATUS_LABEL[o.status]}`,
      href: `/admin/orders?q=${encodeURIComponent(o.reference)}#tellimus-${o.id}`,
    })),
    ...userRows.map((u) => ({ kind: "user" as const, id: u.id, title: u.email, sub: "Konto", href: `/admin/users?q=${encodeURIComponent(u.email)}#konto-${u.id}` })),
    ...codeRows.map((c) => ({ kind: "code" as const, id: c.id, title: c.code, sub: c.note?.trim() || "Sooduskood", href: `/admin/codes#kood-${c.id}` })),
    ...creatorRows.map((c) => ({ kind: "creator" as const, id: c.id, title: c.name, sub: `/r/${c.slug}`, href: `/admin/creators#looja-${c.id}` })),
  ];
}
