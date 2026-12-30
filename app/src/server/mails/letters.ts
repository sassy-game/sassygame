import { photoNameFor } from "@/components/photo/photos";
import { formatDate, formatMoment, formatOnDay, formatUntil } from "@/components/content/format";
import { WORLD_OF_KIND, type PackKind } from "@/domain/game-kinds";
import type { GiftCard } from "@/domain/gift-cards";
import { wordsOf, type MailSettings } from "@/domain/mails";
import type { Order } from "@/domain/orders";
import type { Present } from "@/domain/presents";
import { refundBy, withdrawUntil, type Withdrawal } from "@/domain/withdrawals";
import type { Locale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick, type I18n } from "@/i18n/field";
import { formatPrice, formatPriceShort } from "@/lib/money";
import { routes } from "@/lib/routes";
import { mediaUrl } from "../media-url";
import { makeLetter, type Footer, type Letter, type Link, type Part, type Row } from "./layout";

// The shop's own letters, each made from the owner's words (domain/mails.ts) and what the letter is about. Pure: the
// admin's picture of a letter, the tests and the real thing all come from here.

/** The lines that are not the owner's to change: what the law wants, how long a code works, the foot. */
const FIXED = {
  et: {
    codeNote: "Kehtib 30 minutit, töötab ühe korra",
    orButton: "Või vajuta nuppu:",
    whyLogin: "Kui sa ei palunud sisselogimist, kustuta see kiri.",
    whyOrder: "See kiri kinnitab sinu ostu. Hoia see alles.",
    inboxLogin: "Kehtib 30 minutit.",
    inboxOrder: "Pakk ootab sind Minu mängude all.",
    inboxBundle: "Pakid ootavad sind Minu mängude all.",
    order: "Tellimus",
    date: "Kuupäev",
    discount: "Soodustus",
    paid: "Makstud",
    nowOne: "Maksmisel palusid paki kohe avada ja kinnitasid, et 14-päevast tagastusõigust sel juhul ei ole.",
    nowAll: "Maksmisel palusid pakid kohe avada ja kinnitasid, et 14-päevast tagastusõigust sel juhul ei ole.",
    terms: "Ostu- ja tagastustingimused",
    gift: "Kinkekaart",
    giftCode: "Kaardi kood",
    valid: "Kehtib {until}",
    quote: "„{text}”",
    giftHow: "Sisesta kood maksmisel. Mis üle jääb, ootab kaardil järgmist korda. Hoia koodi nagu raha.",
    whyGift: "Said selle kirja, sest keegi kinkis sulle kinkekaardi. Mäng on täiskasvanutele.",
    inboxGift: "Kinkija on {name}. Kood on kirjas.",
    inboxGiftBought: "Kaardi kood on kirjas.",
    giftTo: "Saaja",
    giftFrom: "Kellelt",
    giftWhen: "Saadame",
    giftNow: "Kohe",
    giftSpare: "Kui kiri saajani ei jõua, anna talle kood ise edasi.",
    presentOne: "mängu kahele",
    presentThree: "kolm mängu kahele",
    presentKeep: "Mäng jääb sinu kontole.",
    presentKeepAll: "Mängud jäävad sinu kontole.",
    presentWaits: "Kingitus ootab sind {until}.",
    whyPresent: "Said selle kirja, sest keegi ostis sulle kingituse. Mäng on täiskasvanutele.",
    inboxPresent: "Kinkija on {name}.",
    inboxPresentBought: "Kingituse link on kirjas.",
    presentLink: "Kingituse link. Seda saab avada ühe korra, anna see ainult saajale:",
    presentSpare: "Kui kiri saajani ei jõua, saad lingi ise edasi anda. Seda saab avada ühe korra:",
    presentByLink: "Annad lingi ise",
    whyOffer: "Said selle kirja, sest soovisid SASSYGAME'i pakkumisi ja uudiseid.",
    stop: "Ei soovi enam pakkumisi",
    inboxRemind1: "Sinu valik on alles.",
    inboxRemind2: "Viimane päev: {day}.",
    changedMind: "Mõtlesid ümber? Siis ei pea sa midagi tegema.",
    yourCode: "Sinu kood",
    codeByItself: "Nupp lisab koodi ise",
    codeOnce: "Kood kehtib ühe korra ja ainult sellele pakile.",
    reg: "reg",
    questions: "Küsimused:",
    adults: "Ainult 18+",
  },
  en: {
    codeNote: "Works once, for 30 minutes",
    orButton: "Or tap the button:",
    whyLogin: "If you did not ask to sign in, delete this e-mail.",
    whyOrder: "This e-mail confirms your purchase. Keep it.",
    inboxLogin: "Works for 30 minutes.",
    inboxOrder: "The pack is waiting in My games.",
    inboxBundle: "The packs are waiting in My games.",
    order: "Order",
    date: "Date",
    discount: "Discount",
    paid: "Paid",
    nowOne: "At checkout you asked us to open the pack right away and confirmed that the 14-day right of withdrawal then no longer applies.",
    nowAll: "At checkout you asked us to open the packs right away and confirmed that the 14-day right of withdrawal then no longer applies.",
    terms: "Purchase and refund terms",
    gift: "Gift card",
    giftCode: "Card code",
    valid: "Valid {until}",
    quote: "“{text}”",
    giftHow: "Type the code at checkout. What is left stays on the card for next time. Keep the code like money.",
    whyGift: "You got this e-mail because someone gave you a gift card. The game is for adults.",
    inboxGift: "It is from {name}. The code is inside.",
    inboxGiftBought: "The card's code is inside.",
    giftTo: "For",
    giftFrom: "From",
    giftWhen: "We send it",
    giftNow: "Right away",
    giftSpare: "If the e-mail does not reach them, pass the code on yourself.",
    presentOne: "a game for two",
    presentThree: "three games for two",
    presentKeep: "The game stays in your account.",
    presentKeepAll: "The games stay in your account.",
    presentWaits: "The gift waits for you {until}.",
    whyPresent: "You got this e-mail because someone bought you a gift. The game is for adults.",
    inboxPresent: "It is from {name}.",
    inboxPresentBought: "The gift's link is inside.",
    presentLink: "The gift's link. It can be opened once, so give it only to the person it is for:",
    presentSpare: "If the e-mail does not reach them, pass the link on yourself. It can be opened once:",
    presentByLink: "You pass the link on",
    whyOffer: "You got this e-mail because you asked for SASSYGAME offers and news.",
    stop: "No more offers, please",
    inboxRemind1: "Your choice is still here.",
    inboxRemind2: "Last day: {day}.",
    changedMind: "Changed your mind? Then there is nothing you need to do.",
    yourCode: "Your code",
    codeByItself: "The button adds the code for you",
    codeOnce: "The code works once, and only for this pack.",
    reg: "reg",
    questions: "Questions:",
    adults: "18+ only",
  },
  ru: {
    codeNote: "Действует 30 минут, срабатывает один раз",
    orButton: "Или нажмите на кнопку:",
    whyLogin: "Если вы не запрашивали вход, удалите это письмо.",
    whyOrder: "Это письмо подтверждает вашу покупку. Сохраните его.",
    inboxLogin: "Действует 30 минут.",
    inboxOrder: "Набор ждёт вас в «Моих играх».",
    inboxBundle: "Наборы ждут вас в «Моих играх».",
    order: "Заказ",
    date: "Дата",
    discount: "Скидка",
    paid: "Оплачено",
    nowOne: "При оплате вы попросили сразу открыть набор и подтвердили, что в этом случае 14-дневного права на отказ от покупки нет.",
    nowAll: "При оплате вы попросили сразу открыть наборы и подтвердили, что в этом случае 14-дневного права на отказ от покупки нет.",
    terms: "Условия покупки и возврата",
    gift: "Подарочная карта",
    giftCode: "Код карты",
    valid: "Действует {until}",
    quote: "«{text}»",
    giftHow: "Введите код при оплате. Остаток сохранится на карте до следующего раза. Берегите код, как деньги.",
    whyGift: "Вы получили это письмо, потому что вам подарили карту. Игра для взрослых.",
    inboxGift: "Подарок от {name}. Код внутри.",
    inboxGiftBought: "Код карты внутри.",
    giftTo: "Кому",
    giftFrom: "От кого",
    giftWhen: "Отправим",
    giftNow: "Сразу",
    giftSpare: "Если письмо не дойдёт, передайте код сами.",
    presentOne: "игру для двоих",
    presentThree: "три игры для двоих",
    presentKeep: "Игра останется в вашем аккаунте.",
    presentKeepAll: "Игры останутся в вашем аккаунте.",
    presentWaits: "Подарок ждёт вас {until}.",
    whyPresent: "Вы получили это письмо, потому что вам купили подарок. Игра для взрослых.",
    inboxPresent: "Подарок от {name}.",
    inboxPresentBought: "Ссылка на подарок внутри.",
    presentLink: "Ссылка на подарок. Она открывается один раз, дайте её только тому, кому он предназначен:",
    presentSpare: "Если письмо не дойдёт, передайте ссылку сами. Она открывается один раз:",
    presentByLink: "Ссылку передаёте вы",
    whyOffer: "Вы получили это письмо, потому что просили присылать предложения и новости SASSYGAME.",
    stop: "Больше не присылать предложения",
    inboxRemind1: "Ваш выбор сохранён.",
    inboxRemind2: "Последний день: {day}.",
    changedMind: "Передумали? Тогда ничего делать не нужно.",
    yourCode: "Ваш код",
    codeByItself: "Кнопка добавит код сама",
    codeOnce: "Код действует один раз и только для этого набора.",
    reg: "рег. №",
    questions: "Вопросы:",
    adults: "Только 18+",
  },
} satisfies Record<Locale, Record<string, string>>;

export type LetterContext = { settings: MailSettings; site: string };

function footer({ settings }: LetterContext, locale: Locale, why: string): Footer {
  const f = FIXED[locale];
  const c = settings.company;
  return {
    why,
    company: [c.name, c.regCode && `${f.reg} ${c.regCode}`].filter(Boolean).join(", "),
    ...(c.email ? { questions: { label: f.questions, email: c.email } } : {}),
    adults: f.adults,
  };
}

/** The foot of a letter that is an offer: why it came, and the way out of the next ones. */
export const offerFooter = (ctx: LetterContext, locale: Locale, stopHref: string): Footer => ({
  ...footer(ctx, locale, FIXED[locale].whyOffer),
  stop: { label: FIXED[locale].stop, href: stopHref },
});

/** Where an answer to a letter goes: the owner's address, once it is filled in. */
export const replyTo = (s: MailSettings) => s.company.email || undefined;

export type LetterPack = { slug: string; kind: PackKind; title: I18n; coverKey: string | null };

/** A pack's picture in a letter: its own cover, or our photo in the shape the letter needs (public/mail). */
export function packPicture(site: string, pack: Pick<LetterPack, "slug" | "kind" | "coverKey">, shape: "top" | "card"): string {
  if (pack.coverKey) return site + mediaUrl(pack.coverKey);
  return `${site}/mail/${shape}/${photoNameFor(pack.slug, WORLD_OF_KIND[pack.kind])}.jpg`;
}

/** The sign-in letter: the code, large, and a button that does the same. No `link` for the installed app: the code alone. */
export function loginLetter(ctx: LetterContext, locale: Locale, d: { code: string; link: string | null }): Letter {
  const f = FIXED[locale];
  const w = wordsOf(ctx.settings.texts.login, locale, { kood: d.code });
  return makeLetter({
    locale,
    site: ctx.site,
    subject: w.subject,
    preheader: f.inboxLogin,
    parts: [
      { is: "heading", text: w.heading },
      { is: "text", text: w.text },
      { is: "code", code: d.code, note: f.codeNote, large: true },
      ...(d.link ? ([{ is: "text", text: f.orButton }, { is: "button", label: w.button, href: d.link }] as const) : []),
    ],
    footer: footer(ctx, locale, f.whyLogin),
  });
}

export type OrderForLetter = Pick<Order, "reference" | "priceCents" | "discountCents" | "discountCode" | "giftCardCents" | "amountCents" | "paidAt" | "createdAt" | "immediateAccessAt">;

const nbsp = (s: string) => s.replace(/ /g, "\u00a0");

/** The two links at the end of every purchase letter: the way out of the purchase, with its number, and the terms. */
const afterLinks = (ctx: LetterContext, locale: Locale, order: Pick<OrderForLetter, "reference">): Link[] => [
  { label: getDict(locale).withdraw.title, href: ctx.site + routes.withdraw(locale, order.reference) },
  { label: FIXED[locale].terms, href: ctx.site + routes.legal(locale, "refunds") },
];

/** Until when a gift card or a present can be withdrawn from; a pack opened at once says that it cannot. */
const withdrawLine = (locale: Locale, order: Pick<OrderForLetter, "paidAt" | "createdAt">) =>
  fill(getDict(locale).withdraw.letter.bought, { until: nbsp(formatUntil(withdrawUntil(order.paidAt ?? order.createdAt), locale)) });

/** The purchase letter, for one pack or for the bundle's three. */
export function orderLetter(ctx: LetterContext, locale: Locale, d: { order: OrderForLetter; packs: LetterPack[]; bundleTitle: I18n | null }): Letter {
  const f = FIXED[locale];
  const { order, packs } = d;
  const bundle = d.bundleTitle !== null;
  const title = (p: LetterPack) => pick(p.title, locale);
  const bundleName = pick(d.bundleTitle, locale);
  const w = wordsOf(ctx.settings.texts[bundle ? "bundle" : "order"], locale, { pakk: packs[0] ? title(packs[0]) : "", komplekt: bundleName });
  const worlds = getDict(locale).common.worlds;
  const money = (cents: number) => formatPrice(cents, locale);

  const rows: Row[] = [
    { label: f.order, value: order.reference },
    { label: f.date, value: formatDate(order.paidAt ?? order.createdAt, locale).replace(/ /g, "\u00a0") },
    ...(bundle
      ? packs.map((p) => ({ label: title(p), value: worlds[WORLD_OF_KIND[p.kind]].title }))
      : [{ label: packs[0] ? title(packs[0]) : "SASSYGAME", value: money(order.priceCents) }]),
    ...(order.discountCents > 0 ? [{ label: order.discountCode ? `${f.discount} ${order.discountCode}` : f.discount, value: `−${money(order.discountCents)}` }] : []),
    ...(order.giftCardCents > 0 ? [{ label: f.gift, value: `−${money(order.giftCardCents)}` }] : []),
    { label: f.paid, value: money(order.amountCents), strong: true },
  ];
  const href = ctx.site + (bundle || !packs[0] ? routes.my(locale) : routes.play(locale, packs[0].slug));
  const parts: Part[] = [
    ...(bundle
      ? [{ is: "hand", photos: packs.map((p) => packPicture(ctx.site, p, "card")) } as const]
      : packs[0]
        ? // our own photos fade into the black by themselves; an uploaded cover does not, so it stands as a card
          [packs[0].coverKey ? ({ is: "card", photo: packPicture(ctx.site, packs[0], "card"), title: "" } as const) : ({ is: "picture", photo: packPicture(ctx.site, packs[0], "top"), href } as const)]
        : []),
    { is: "heading", text: w.heading },
    { is: "text", text: w.text, strong: bundle || !packs[0] ? undefined : title(packs[0]) },
    { is: "button", label: w.button, href },
    { is: "rows", rows },
    { is: "fine", text: order.immediateAccessAt ? (bundle ? f.nowAll : f.nowOne) : "", link: afterLinks(ctx, locale, order) },
  ];
  return makeLetter({ locale, site: ctx.site, subject: w.subject, preheader: bundle ? f.inboxBundle : f.inboxOrder, parts, footer: footer(ctx, locale, f.whyOrder) });
}

export type GiftForLetter = Pick<GiftCard, "code" | "amountCents" | "recipientEmail" | "senderName" | "message" | "sendAt" | "expiresAt">;

const giftCode = (locale: Locale, card: GiftForLetter): Part => {
  const f = FIXED[locale];
  return { is: "code", label: f.giftCode, code: card.code, note: f.valid.replace("{until}", nbsp(formatUntil(card.expiresAt, locale))) };
};

/** The gift card's letter, to the person it is for. */
export function giftLetter(ctx: LetterContext, locale: Locale, card: GiftForLetter): Letter {
  const f = FIXED[locale];
  const amount = formatPriceShort(card.amountCents, locale);
  const w = wordsOf(ctx.settings.texts.gift, locale, { kinkija: card.senderName, summa: amount });
  return makeLetter({
    locale,
    site: ctx.site,
    subject: w.subject,
    preheader: f.inboxGift.replace("{name}", () => card.senderName),
    parts: [
      { is: "gift", amount, label: f.gift },
      { is: "heading", text: w.heading },
      { is: "text", text: w.text },
      ...(card.message ? [{ is: "text", text: f.quote.replace("{text}", () => card.message!), big: true } as const] : []),
      giftCode(locale, card),
      { is: "button", label: w.button, href: ctx.site + routes.store(locale) },
      { is: "fine", text: f.giftHow },
    ],
    footer: footer(ctx, locale, f.whyGift),
  });
}

/** The buyer's own letter about the gift card: what was paid, who gets it and when, and the code in case its letter is lost. */
export function giftBoughtLetter(ctx: LetterContext, locale: Locale, d: { order: OrderForLetter; card: GiftForLetter }): Letter {
  const f = FIXED[locale];
  const { order, card } = d;
  const amount = formatPriceShort(card.amountCents, locale);
  const w = wordsOf(ctx.settings.texts.giftBought, locale, { saaja: card.recipientEmail, summa: amount });
  return makeLetter({
    locale,
    site: ctx.site,
    subject: w.subject,
    preheader: f.inboxGiftBought,
    parts: [
      { is: "gift", amount, label: f.gift },
      { is: "heading", text: w.heading },
      { is: "text", text: w.text },
      giftCode(locale, card),
      { is: "fine", text: f.giftSpare },
      {
        is: "rows",
        rows: [
          { label: f.order, value: order.reference },
          { label: f.date, value: nbsp(formatDate(order.paidAt ?? order.createdAt, locale)) },
          { label: f.giftFrom, value: card.senderName },
          { label: f.giftTo, value: card.recipientEmail },
          { label: f.giftWhen, value: card.sendAt ? nbsp(formatDate(card.sendAt, locale)) : f.giftNow },
          { label: f.paid, value: formatPrice(order.amountCents, locale), strong: true },
        ],
      },
      { is: "button", label: w.button, href: ctx.site + routes.store(locale) },
      { is: "fine", text: withdrawLine(locale, order), link: afterLinks(ctx, locale, order) },
    ],
    footer: footer(ctx, locale, f.whyOrder),
  });
}

export type PresentForLetter = Pick<Present, "token" | "recipientEmail" | "senderName" | "message" | "sendAt" | "expiresAt">;

/** What is given: one pack as a card with its name, the bundle's three as a hand. */
const presentPicture = (ctx: LetterContext, locale: Locale, list: LetterPack[]): Part =>
  list.length === 1
    ? { is: "card", photo: packPicture(ctx.site, list[0], "card"), title: pick(list[0].title, locale) }
    : { is: "hand", photos: list.map((p) => packPicture(ctx.site, p, "card")) };

/** A present's letter, to the person it is for: who gave it, their words, and the button that opens it. */
export function presentLetter(ctx: LetterContext, locale: Locale, d: { present: PresentForLetter; packs: LetterPack[] }): Letter {
  const f = FIXED[locale];
  const { present, packs } = d;
  const one = packs.length === 1;
  const w = wordsOf(ctx.settings.texts.present, locale, { kinkija: present.senderName, kingitus: one ? f.presentOne : f.presentThree });
  // a Russian date ends in "г.", which is the sentence's full stop too
  const waits = f.presentWaits.replace("{until}", () => nbsp(formatUntil(present.expiresAt, locale))).replace(/\.\.$/, ".");
  return makeLetter({
    locale,
    site: ctx.site,
    subject: w.subject,
    preheader: f.inboxPresent.replace("{name}", () => present.senderName),
    parts: [
      presentPicture(ctx, locale, packs),
      { is: "heading", text: w.heading },
      { is: "text", text: w.text },
      ...(present.message ? [{ is: "text", text: f.quote.replace("{text}", () => present.message!), big: true } as const] : []),
      { is: "button", label: w.button, href: ctx.site + routes.present(locale, present.token) },
      { is: "fine", text: `${one ? f.presentKeep : f.presentKeepAll}\n${waits}` },
    ],
    footer: footer(ctx, locale, f.whyPresent),
  });
}

/** The buyer's own letter about a present: what was paid, who gets it and when, and its link, to pass on by themselves. */
export function presentBoughtLetter(ctx: LetterContext, locale: Locale, d: { order: OrderForLetter; present: PresentForLetter; packs: LetterPack[]; bundleTitle: I18n | null }): Letter {
  const f = FIXED[locale];
  const { order, present, packs } = d;
  const names = packs.map((p) => pick(p.title, locale));
  const what = d.bundleTitle ? pick(d.bundleTitle, locale) : (names[0] ?? "SASSYGAME");
  const w = wordsOf(ctx.settings.texts.presentBought, locale, { pakk: what });
  const worlds = getDict(locale).common.worlds;
  const link = ctx.site + routes.present(locale, present.token);
  return makeLetter({
    locale,
    site: ctx.site,
    subject: w.subject,
    preheader: f.inboxPresentBought,
    parts: [
      presentPicture(ctx, locale, packs),
      { is: "heading", text: w.heading },
      { is: "text", text: w.text },
      { is: "fine", text: present.recipientEmail ? f.presentSpare : f.presentLink, link: { label: link, href: link } },
      {
        is: "rows",
        rows: [
          { label: f.order, value: order.reference },
          { label: f.date, value: nbsp(formatDate(order.paidAt ?? order.createdAt, locale)) },
          ...(d.bundleTitle
            ? packs.map((p, i) => ({ label: names[i], value: worlds[WORLD_OF_KIND[p.kind]].title }))
            : [{ label: what, value: formatPrice(order.priceCents, locale) }]),
          { label: f.giftFrom, value: present.senderName },
          { label: f.giftTo, value: present.recipientEmail ?? f.presentByLink },
          ...(present.recipientEmail ? [{ label: f.giftWhen, value: present.sendAt ? nbsp(formatDate(present.sendAt, locale)) : f.giftNow }] : []),
          { label: f.paid, value: formatPrice(order.amountCents, locale), strong: true },
        ],
      },
      { is: "button", label: w.button, href: ctx.site + routes.store(locale) },
      { is: "fine", text: withdrawLine(locale, order), link: afterLinks(ctx, locale, order) },
    ],
    footer: footer(ctx, locale, f.whyOrder),
  });
}

export type WithdrawalForLetter = Pick<Withdrawal, "name" | "contract" | "email" | "createdAt">;

/** The statement as the page and the letter repeat it: what was sent and when. */
export function withdrawalRows(locale: Locale, w: WithdrawalForLetter): Row[] {
  const r = getDict(locale).withdraw.rows;
  return [
    { label: r.statement, value: r.withdraw },
    { label: r.name, value: w.name },
    { label: r.order, value: w.contract },
    { label: r.email, value: w.email },
    { label: r.sent, value: formatMoment(w.createdAt, locale) },
  ];
}

/** What happens next, with the day the money must be back by. */
export const withdrawalNext = (locale: Locale, w: Pick<Withdrawal, "createdAt">) =>
  fill(getDict(locale).withdraw.done.next, { day: nbsp(formatOnDay(refundBy(w.createdAt), locale, true)) });

/**
 * Anyone can write any address on the page, so what they typed must not become a link in somebody else's letter: a mail
 * program makes one of "example.com" by itself. An invisible space after each dot, colon and slash stops that.
 */
const notALink = (s: string) => s.replace(/[.:/@](?=\S)/g, "$&\u200b");

/**
 * The confirmation of a withdrawal (VÕS § 56⁴ lg 4): what was sent, and the date and time. The same words whatever the
 * shop knows of the order, so the letter tells nobody whether it exists. Not the owner's to change: the law wants it.
 */
export function withdrawalLetter(ctx: LetterContext, locale: Locale, w: WithdrawalForLetter): Letter {
  const l = getDict(locale).withdraw.letter;
  return makeLetter({
    locale,
    site: ctx.site,
    subject: l.subject,
    preheader: l.text,
    parts: [
      { is: "heading", text: l.heading },
      { is: "text", text: l.text },
      { is: "rows", rows: withdrawalRows(locale, { ...w, name: notALink(w.name), contract: notALink(w.contract), email: notALink(w.email) }) },
      { is: "text", text: withdrawalNext(locale, w) },
      { is: "text", text: l.pack },
    ],
    footer: footer(ctx, locale, l.keep),
  });
}

export type ReminderForLetter = {
  /** One pack, or a bundle's three. */
  packs: LetterPack[];
  /** Where the purchase goes on: a path of the site. */
  path: string;
  /** What it costs now. */
  cents: number;
  /** The page that stops the offers. */
  stopHref: string;
  /** The second letter: its personal code, the price without it and the code's last moment. */
  offer?: { code: string; percent: number; fullCents: number; endsAt: Date };
};

/** The letter about an unfinished purchase: the first without a discount, the second with a code of its own. */
export function reminderLetter(ctx: LetterContext, locale: Locale, d: ReminderForLetter): Letter {
  const f = FIXED[locale];
  const { packs, offer } = d;
  const price = formatPrice(d.cents, locale);
  const title = packs.length === 1 ? pick(packs[0].title, locale) : "";
  const w = wordsOf(ctx.settings.texts[offer ? "remind2" : "remind1"], locale, {
    pakk: packs.map((p) => pick(p.title, locale)).join(", "),
    hind: price,
    ...(offer ? { soodustus: `${offer.percent}%`, kuupäev: nbsp(formatOnDay(offer.endsAt, locale)) } : {}),
  });
  const lastDay = offer ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "Europe/Tallinn" }).format(offer.endsAt) : "";
  return makeLetter({
    locale,
    site: ctx.site,
    subject: w.subject,
    preheader: offer ? f.inboxRemind2.replace("{day}", () => lastDay) : f.inboxRemind1,
    parts: [
      packs.length === 1 ? { is: "card", photo: packPicture(ctx.site, packs[0], "card"), title } : { is: "hand", photos: packs.map((p) => packPicture(ctx.site, p, "card")) },
      { is: "heading", text: w.heading },
      ...(offer ? [{ is: "price", old: formatPrice(offer.fullCents, locale), now: price } as const] : []),
      { is: "text", text: w.text },
      ...(offer ? [{ is: "code", label: f.yourCode, code: offer.code, note: f.codeByItself } as const] : []),
      { is: "button", label: w.button, href: ctx.site + d.path },
      { is: "fine", text: offer ? f.codeOnce : f.changedMind },
    ],
    footer: offerFooter(ctx, locale, d.stopHref),
  });
}
