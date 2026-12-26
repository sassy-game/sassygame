import type { MailKind } from "@/domain/mails";

/** What the owner reads about each letter. */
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
};

/** The words the shop fills in, as the buttons name them. */
export const WORD_LABEL: Record<string, string> = { kood: "kood", pakk: "paki nimi", komplekt: "komplekti nimi" };
