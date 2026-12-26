import { and, eq, inArray } from "drizzle-orm";
import type { Q } from "@/db/client";
import { discountCodes, packs } from "@/db/schema";
import { formatOnDay, formatUntil } from "@/components/content/format";
import { fail, tallinnDayStart, type FormResult } from "@/domain/admin/form";
import type { CampaignBlock, Target } from "@/domain/campaign-blocks";
import {
  campaignKey,
  dueReaders,
  getCampaign,
  markSending,
  noteProgress,
  sendingCampaigns,
  stillGoes,
  type CampaignContent,
} from "@/domain/campaigns";
import { codeProblem, paidUses } from "@/domain/discounts";
import { loadMailSettings, offerReaders } from "@/domain/mails";
import { parsePlaceValue } from "@/domain/site-photos";
import { LOCALES, type Locale } from "@/i18n/config";
import { hasLocale, pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { serverEnv } from "../env";
import { mailConfigured, mailLimit, mailsToday } from "../mail";
import { mediaUrl } from "../media-url";
import { makeLetter, type Letter, type Part } from "./layout";
import { offerFooter, packPicture } from "./letters";
import { stopHeaders } from "./remind";
import { addressed, context, localeOf, sendOnce, type Send } from "./send";

// The owner's own letters: from parts to a letter, what she is told before she sends one, and the sending itself. It goes
// out at once as far as the day's share allows, and the rest with the following mornings' runs (api/cron/mail/morning).

const CODE_AT: Record<Locale, string> = { et: "Kood maksmisel", en: "Code at checkout", ru: "Код при оплате" };

type PackRow = Pick<typeof packs.$inferSelect, "id" | "slug" | "kind" | "title" | "coverKey" | "priceCents">;
type CodeRow = typeof discountCodes.$inferSelect;
type Found = { packs: Map<string, PackRow>; codes: Map<string, { code: CodeRow; works: boolean }> };

/** Every pack and code the letter names, looked up once. A pack that is not for sale any more is left out of it. */
async function lookUp(db: Q, blocks: CampaignBlock[], now: Date): Promise<Found> {
  const packIds = blocks.flatMap((b) => (b.is === "packs" ? b.packIds : (b.is === "picture" || b.is === "button") && b.to.startsWith("pack:") ? [b.to.slice(5)] : []));
  const codeIds = blocks.flatMap((b) => (b.is === "code" && b.codeId ? [b.codeId] : []));
  const [packRows, codeRows] = await Promise.all([
    packIds.length
      ? db
          .select({ id: packs.id, slug: packs.slug, kind: packs.kind, title: packs.title, coverKey: packs.coverKey, priceCents: packs.priceCents })
          .from(packs)
          .where(and(inArray(packs.id, packIds), eq(packs.status, "published")))
      : [],
    codeIds.length ? db.select().from(discountCodes).where(inArray(discountCodes.id, codeIds)) : [],
  ]);
  const codes = await Promise.all(
    // a code of one person's own never goes to everyone
    codeRows.filter((c) => !c.userId).map(async (code) => [code.id, { code, works: !codeProblem(code, code.maxUses === null ? 0 : await paidUses(db, code.id), now) }] as const),
  );
  return { packs: new Map(packRows.map((p) => [p.id, p])), codes: new Map(codes) };
}

function hrefOf(to: Target, locale: Locale, found: Found): string | null {
  if (to.startsWith("pack:")) {
    const pack = found.packs.get(to.slice(5));
    // gone from the store since: the store itself is the nearest page
    return pack ? routes.pack(locale, pack.slug) : routes.store(locale);
  }
  switch (to) {
    case "home":
      return routes.home(locale);
    case "store":
      return routes.store(locale);
    case "bundle":
      return routes.bundle(locale);
    case "giftCard":
      return routes.giftCard(locale);
    case "questions":
    case "games":
    case "room":
      return routes.world(locale, to);
    default:
      return null;
  }
}

/** One part as the letter shows it; null: nothing to show yet (an empty text, no code chosen), so it is left out. */
function partOf(b: CampaignBlock, locale: Locale, site: string, found: Found): Part | null {
  const link = (to: Target) => {
    const path = hrefOf(to, locale, found);
    return path ? site + path : null;
  };
  switch (b.is) {
    case "picture": {
      const p = parsePlaceValue(b.photo);
      if (!p || "none" in p) return null;
      return { is: "picture", photo: "photo" in p ? `${site}/mail/top/${p.photo}.jpg` : site + mediaUrl(p.media), href: link(b.to) ?? undefined };
    }
    case "heading":
    case "text": {
      const text = pick(b.text, locale);
      return text ? { is: b.is, text } : null;
    }
    case "packs": {
      const tiles = b.packIds.flatMap((id) => {
        const p = found.packs.get(id);
        if (!p) return [];
        return [{ photo: packPicture(site, p, "card"), title: pick(p.title, locale), sub: p.priceCents > 0 ? formatPrice(p.priceCents, locale) : undefined, href: site + routes.pack(locale, p.slug) }];
      });
      return tiles.length ? { is: "tiles", tiles } : null;
    }
    case "code": {
      const c = b.codeId ? found.codes.get(b.codeId)?.code : null;
      if (!c) return null;
      const until = c.endsAt ? formatUntil(c.endsAt, locale) : null;
      return { is: "code", label: CODE_AT[locale], code: c.code, note: until ? { et: `Kehtib ${until}`, en: `Valid ${until}`, ru: `Действует ${until}` }[locale] : undefined };
    }
    case "button": {
      const [label, href] = [pick(b.label, locale), link(b.to)];
      return label && href ? { is: "button", label, href } : null;
    }
  }
}

type Make = (locale: Locale, stopHref: string) => Letter;

/** Looks everything up once and gives back what makes the letter for one reader: their language, their way out. */
async function prepare(db: Q, content: CampaignContent, now: Date): Promise<{ make: Make; settings: Awaited<ReturnType<typeof loadMailSettings>>; found: Found }> {
  const [settings, found] = await Promise.all([loadMailSettings(db), lookUp(db, content.blocks, now)]);
  const ctx = context(settings);
  const make: Make = (locale, stopHref) =>
    makeLetter({
      locale,
      site: ctx.site,
      subject: pick(content.subject, locale),
      preheader: pick(content.preheader, locale) || undefined,
      parts: content.blocks.flatMap((b) => partOf(b, locale, ctx.site, found) ?? []),
      footer: offerFooter(ctx, locale, stopHref),
    });
  return { make, settings, found };
}

/** The letter as the admin shows it and sends it as a try. */
export async function campaignSample(db: Q, content: CampaignContent, locale: Locale, now = new Date()): Promise<Letter> {
  return (await prepare(db, content, now)).make(locale, serverEnv().SITE_URL + routes.offers(locale));
}

// ---------------------------------------------------------------- before it goes

/** One run sends at most this many, one after another; the plan's day limit is far below it for now. */
const PER_RUN = 500;

export type CampaignChecks = {
  /** Why it cannot go yet. */
  problems: string[];
  /** What she should know, though it can go. */
  notes: string[];
  total: number;
  by: Record<Locale, number>;
  /** How many go today, and the day the last ones go ("29. detsembril"); null: all go today. */
  today: number;
  lastDay: string | null;
};

const IN_LANG: Record<Locale, string> = { et: "eesti", en: "inglise", ru: "vene" };

/** Texts that Estonian has and this language does not: its readers would get those parts in Estonian. */
const isMissing = (c: CampaignContent, l: Locale) =>
  [c.subject, c.preheader, ...c.blocks.flatMap((b) => (b.is === "heading" || b.is === "text" ? [b.text] : b.is === "button" ? [b.label] : []))].some((t) => pick(t, "et") && !hasLocale(t, l));

/** What the send dialog says (canvas "E-mails", board 19). `configured`: this server can send letters at all. */
export async function campaignChecks(db: Q, c: CampaignContent, now = new Date(), configured = mailConfigured()): Promise<CampaignChecks> {
  const [{ total, by }, sentToday, found] = await Promise.all([offerReaders(db), mailsToday(db, now), lookUp(db, c.blocks, now)]);
  const problems: string[] = [];
  if (!configured) problems.push("Siin arvutis kirju ei saadeta: saatmine töötab ainult veebis.");
  if (!hasLocale(c.subject, "et")) problems.push("Kirjal ei ole veel teemat. Kirjuta see eesti keeles.");
  if (!c.blocks.some((b) => (b.is === "heading" || b.is === "text") && hasLocale(b.text, "et"))) problems.push("Kirjas ei ole veel teksti. Kirjuta pealkiri või tekst eesti keeles.");
  if (!total) problems.push("Keegi ei ole veel pakkumisi soovinud.");

  const perDay = Math.max(1, Math.min(PER_RUN, mailLimit("campaign")));
  const today = Math.min(total, Math.max(0, Math.min(PER_RUN, mailLimit("campaign") - sentToday)));
  const days = Math.ceil((total - today) / perDay);
  const last = tallinnDayStart(now, days);
  const notes: string[] = [];
  for (const b of c.blocks) {
    if (b.is !== "code" || !b.codeId) continue;
    const code = found.codes.get(b.codeId);
    if (!code?.works) problems.push(code ? `Sooduskood ${code.code.code} praegu ei tööta. Vali teine või muuda seda Sooduskoodide all.` : "Kirjas olevat sooduskoodi enam ei ole. Vali teine.");
    else if (code.code.endsAt && code.code.endsAt < tallinnDayStart(now, days + 1)) notes.push(`Sooduskood ${code.code.code} lõpeb samal päeval, kui viimased kirja saavad, või enne seda.`);
  }
  for (const l of LOCALES) {
    if (l === "et" || !by[l] || !isMissing(c, l)) continue;
    notes.push(`${by[l] === 1 ? "1 inimene loeb" : `${by[l]} inimest loevad`} ${IN_LANG[l]} keeles, aga osa ${IN_LANG[l]} tekste on puudu. Need kohad lähevad eesti keeles.`);
  }
  return { problems, notes, total, by, today, lastDay: days ? formatOnDay(last, "et") : null };
}

/** "Saada kõigile": checked again here, then on its way. The letters themselves are sent by `sendCampaigns`. */
export async function startCampaign(db: Q, id: string, now = new Date(), configured = mailConfigured()): Promise<FormResult> {
  const c = await getCampaign(db, id);
  if (!c) return fail({ _: "Kirja ei leitud." });
  const { problems, total } = await campaignChecks(db, c, now, configured);
  if (c.status === "draft" && problems.length) return fail({ _: problems[0] });
  if (c.status !== "draft" || !(await markSending(db, id, total, now))) return fail({ _: "See kiri on juba saadetud." });
  return { ok: true, value: undefined };
}

// ---------------------------------------------------------------- the sending

/** A run ends well before the server's own limit (300 s); what is left goes the next morning. */
const RUN_MS = 200_000;

/**
 * Sends every letter that is on its way, the one sent first going first, until the day's share for campaigns is used up.
 * One letter at a time: Resend takes ten a second from the whole shop, and a sign-in code must always get through. (More
 * than some 2000 readers: Resend's batch call, 100 letters each.)
 */
export async function sendCampaigns(db: Q, send?: Send, now = new Date(), runMs = RUN_MS): Promise<number> {
  const until = Date.now() + runMs;
  let n = 0;
  for (const c of await sendingCampaigns(db)) {
    const { make, settings } = await prepare(db, c, now);
    let full = false;
    for (const person of await dueReaders(db, c, PER_RUN)) {
      full = Date.now() > until;
      if (full) break;
      const r = await sendOnce(db, { key: campaignKey(c.id, person.id), kind: "campaign", share: "campaign", send, now }, async () => {
        if (!(await stillGoes(db, c.id, person.id))) return null;
        const { SITE_URL } = serverEnv();
        const locale = localeOf(person.locale);
        return { ...addressed(person.email, make(locale, SITE_URL + routes.offers(locale, person.mailToken)), settings), headers: stopHeaders(SITE_URL, person.mailToken) };
      });
      full = r === "held";
      if (full) break;
      if (r !== "sent") continue;
      n += 1;
      // the owner may be looking at how far it is
      if (n % 10 === 1) await noteProgress(db, c.id, false, now);
    }
    await noteProgress(db, c.id, !full && !(await dueReaders(db, c, 1)).length, now);
    if (full) break;
  }
  return n;
}
