import type { Tone } from "@/components/admin/ui";
import { fmtDate, tallinnDateString } from "@/domain/admin/form";
import type { Campaign } from "@/domain/campaigns";
import type { MailKind, TextField } from "@/domain/mails";
import type { ReminderSettings } from "@/domain/reminders";
import { pick } from "@/i18n/field";

/** What the owner reads about each letter. A reminder's `when` follows its settings (`reminderWhen`). */
export const MAIL_INFO: Record<MailKind, { title: string; when: string; who: string; lead: string }> = {
  login: {
    title: "Sisselogimiskood",
    when: "Kohe, kui keegi logib sisse",
    who: "Kõik",
    lead: "Läheb igaühele, kes logib sisse: selles on kood ja nupp. Muuda teksti, kõik salvestub ise.",
  },
  order: {
    title: "Ostukinnitus",
    when: "Kohe pärast maksmist",
    who: "Kõik ostjad",
    lead: "Läheb pärast ühe paki ostmist. Tellimuse andmed ja tagastustingimused paneb pood kirja ise. Muuda teksti, kõik salvestub ise.",
  },
  bundle: {
    title: "Ostukinnitus, kolm pakki",
    when: "Kohe pärast komplekti maksmist",
    who: "Komplekti ostjad",
    lead: "Läheb pärast kolme paki komplekti ostmist. Tellimuse andmed paneb pood kirja ise. Muuda teksti, kõik salvestub ise.",
  },
  gift: {
    title: "Kinkekaart",
    when: "Kohe või ostja valitud päeval",
    who: "Kingituse saaja",
    lead: "Läheb inimesele, kellele kaart kingiti. Kaardi koodi, summa ja kinkija sõnumi paneb pood kirja ise. Muuda teksti, kõik salvestub ise.",
  },
  giftBought: {
    title: "Ostukinnitus, kinkekaart",
    when: "Kohe pärast kinkekaardi maksmist",
    who: "Kinkekaardi ostja",
    lead: "Läheb inimesele, kes kinkekaardi ostis. Tellimuse andmed ja kaardi koodi paneb pood kirja ise. Muuda teksti, kõik salvestub ise.",
  },
  present: {
    title: "Kingitud mäng",
    when: "Kohe või ostja valitud päeval",
    who: "Kingituse saaja",
    lead: "Läheb inimesele, kellele mäng või komplekt kingiti. Kinkija sõnumi ja kingituse lingi paneb pood kirja ise. Ära kirjuta teemasse mängu nime: teised võivad seda telefonis näha.",
  },
  presentBought: {
    title: "Ostukinnitus, kingitud mäng",
    when: "Kohe pärast kingituse maksmist",
    who: "Kingituse ostja",
    lead: "Läheb inimesele, kes mängu või komplekti kinkis. Tellimuse andmed ja kingituse lingi paneb pood kirja ise. Muuda teksti, kõik salvestub ise.",
  },
  remind1: {
    title: "Meeldetuletus",
    when: "Pärast pooleli jäänud ostu",
    who: "Pakkumiste soovijad",
    lead: "Läheb õhtul neile, kes soovisid pakkumisi ja jätsid ostu pooleli. Kui inimene vahepeal ostab, kirja ei tule.",
  },
  remind2: {
    title: "Meeldetuletus soodustusega",
    when: "Pärast esimest meeldetuletust",
    who: "Pakkumiste soovijad",
    lead: "Läheb õhtul neile, kes ei lõpetanud paki ostu ka pärast esimest kirja. Kui inimene ostab, kirja ei tule.",
  },
};

export const days = (n: number) => (n === 1 ? "1 päev" : `${n} päeva`);

/** When each reminder goes, as it is set now. */
export const reminderWhen = (s: ReminderSettings) => ({
  remind1: `${days(s.remind1.days)} pärast pooleli jäänud ostu`,
  remind2: `${days(s.remind2.days)} pärast esimest, ${s.remind2.percent}% soodsam`,
});

/** In which fields a letter's words are offered as buttons. */
export const WORDS_AT: Record<MailKind, Partial<Record<TextField, string[]>>> = {
  login: { subject: ["kood"], text: ["kood"] },
  order: { text: ["pakk"] },
  bundle: { heading: ["komplekt"], text: ["komplekt"] },
  gift: { text: ["kinkija", "summa"] },
  giftBought: { text: ["saaja", "summa"] },
  present: { text: ["kinkija", "kingitus"] },
  presentBought: { text: ["pakk"] },
  remind1: { text: ["pakk", "hind"], button: ["hind"] },
  remind2: { subject: ["soodustus"], heading: ["soodustus"], text: ["kuupäev", "soodustus", "hind", "pakk"], button: ["hind"] },
};

/** The words the shop fills in, as the buttons name them. */
export const WORD_LABEL: Record<string, string> = { kood: "kood", pakk: "paki nimi", komplekt: "komplekti nimi", kinkija: "kinkija nimi", kingitus: "mis kingiti", summa: "kaardi summa", saaja: "saaja aadress", hind: "hind", soodustus: "soodustus", kuupäev: "viimane päev" };

/** The state of a letter the owner wrote: the tag's colour and its word. */
export const CAMPAIGN_STATE: Record<Campaign["status"], [Tone, string]> = {
  sending: ["warn", "Saatmisel"],
  draft: ["off", "Mustand"],
  sent: ["ok", "Saadetud"],
  stopped: ["off", "Peatatud"],
};

/** Such a letter is known by its subject. */
export const campaignTitle = (c: Pick<Campaign, "subject">) => pick(c.subject, "et") || "Nimetu kiri";

const people = (n: number) => (n === 1 ? "1 inimene" : `${n} inimest`);

/** The first letters are going out right now: they start at once and take a few minutes at most. */
export const justSent = (c: Campaign, now: Date) => c.status === "sending" && !!c.startedAt && now.getTime() - c.startedAt.getTime() < 4 * 60_000;

/** What the list says about it: when, and how far it is. */
export function campaignLines(c: Campaign, now: Date): { when: string; how: string } {
  const today = tallinnDateString(c.updatedAt) === tallinnDateString(now);
  switch (c.status) {
    case "draft":
      return { when: today ? "Muudetud täna" : `Muudetud ${fmtDate(c.updatedAt)}`, how: "" };
    case "sending":
      return { when: people(c.recipients), how: `${c.sentCount} / ${c.recipients}, ${justSent(c, now) ? "saadan praegu" : "jätkub hommikul"}` };
    case "stopped":
      return { when: `Peatatud ${fmtDate(c.finishedAt)}`, how: `${c.sentCount} / ${c.recipients}` };
    case "sent":
      return { when: `Saadetud ${fmtDate(c.startedAt)}`, how: people(c.sentCount) };
  }
}
