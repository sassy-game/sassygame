import { and, asc, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Q } from "@/db/client";
import { cards, creators, discountCodes, orders, packs, pages, posts, scenarios, users } from "@/db/schema";
import { LOCALES } from "@/i18n/config";
import { pick, type I18n } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { listGiftCards } from "./gift-cards";
import { containsPattern, ORDER_STATUS_LABEL } from "./orders";
import { PAGE_KEYS, PAGE_LABEL, type PageKey } from "./pages";

// Search everywhere (docs/design/admin.md 3, `CommandSearch`): packs by title and address, card text, scenarios (their
// texts and steps), articles, the
// legal pages, orders by reference or e-mail, users by e-mail, codes, gift cards and creators. A few hits per kind, each with the
// address that opens it (a row that opens in place gets its #anchor).

export const SEARCH_MIN = 2;
const PER_KIND = 5;

export type HitKind = "pack" | "card" | "scenario" | "post" | "page" | "order" | "user" | "code" | "gift" | "creator";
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

/** Any language of any step (a jsonb array of translated texts) contains the pattern. */
const anyStep = (col: AnyPgColumn, pattern: string): SQL =>
  sql`exists (select 1 from jsonb_array_elements(${col}) s, jsonb_each_text(case when jsonb_typeof(s) = 'object' then s else '{}'::jsonb end) t where t.value ilike ${pattern})`;

const texts = (...values: I18n[]) => values.flatMap((v) => LOCALES.map((l) => v[l] ?? "")).filter((t) => t.trim());
const STATUS: Record<string, string> = { draft: "Mustand", published: "Avaldatud", archived: "Arhiivis" };

export async function searchEverywhere(db: Q, raw: string): Promise<Hit[]> {
  const q = raw.trim().slice(0, 100);
  if (q.length < SEARCH_MIN) return [];
  const like = containsPattern(q);

  const [packRows, cardRows, scenarioRows, postRows, pageRows, orderRows, userRows, codeRows, creatorRows, gifts] = await Promise.all([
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
      .select({
        id: scenarios.id,
        packId: scenarios.packId,
        title: scenarios.title,
        tagline: scenarios.tagline,
        intro: scenarios.intro,
        setup: scenarios.setup,
        rules: scenarios.rules,
        steps: scenarios.steps,
        slug: scenarios.slug,
        packTitle: packs.title,
      })
      .from(scenarios)
      .innerJoin(packs, eq(packs.id, scenarios.packId))
      .where(
        or(
          anyLang(scenarios.title, like),
          ilike(scenarios.slug, like),
          anyLang(scenarios.tagline, like),
          anyLang(scenarios.intro, like),
          anyLang(scenarios.setup, like),
          anyLang(scenarios.rules, like),
          anyStep(scenarios.steps, like),
        ),
      )
      .orderBy(asc(packs.position), asc(scenarios.position))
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
    db.select({ id: discountCodes.id, code: discountCodes.code, note: discountCodes.note }).from(discountCodes).where(and(isNull(discountCodes.userId), or(ilike(discountCodes.code, like), ilike(discountCodes.note, like)))).limit(PER_KIND),
    db.select({ id: creators.id, name: creators.name, slug: creators.slug }).from(creators).where(or(ilike(creators.name, like), ilike(creators.slug, like))).limit(PER_KIND),
    listGiftCards(db, q),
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
    ...scenarioRows.map((s) => {
      const title = pick(s.title, "et") || "Nimetu stsenaarium";
      const inTitle = texts(s.title).some((t) => t.toLowerCase().includes(needle)) || s.slug.includes(needle);
      return {
        kind: "scenario" as const,
        id: s.id,
        title,
        // where the words were found, unless in the title; then the pack it belongs to
        sub: inTitle ? pick(s.packTitle, "et") || "Nimetu pakk" : snippet(texts(s.tagline, s.intro, s.setup, s.rules, ...(s.steps ?? [])), q),
        href: `/admin/packs/${s.packId}/scenarios/${s.id}`,
      };
    }),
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
    ...gifts.rows.slice(0, PER_KIND).map(({ card }) => ({
      kind: "gift" as const,
      id: card.id,
      title: card.code,
      sub: `${formatPrice(card.amountCents, "et")}, ${card.recipientEmail}`,
      href: `/admin/gift-cards?card=${card.id}#kinkekaart-${card.id}`,
    })),
    ...creatorRows.map((c) => ({ kind: "creator" as const, id: c.id, title: c.name, sub: `/r/${c.slug}`, href: `/admin/creators#looja-${c.id}` })),
  ];
}
