"use client";

import { useSyncExternalStore } from "react";
import type { PaymentMethod } from "@/server/payments/provider";

// The gift card's and a present's form as it is being filled in (one draft for both: who it is for stays the same when
// someone changes their mind about what to give), kept in this tab only (sessionStorage): signing in before paying, or a
// payment that did not go through, never costs the buyer what they wrote. It is never in the address, because it holds
// another person's e-mail. When storage is blocked, it is kept while the page is open.

const KEY = "sg-gift-card";
export type GiftDraft = { amount: number; how: "mail" | "link"; email: string; sender: string; message: string; when: "now" | "day"; sendOn: string; method: PaymentMethod };
const EMPTY: GiftDraft = { amount: 0, how: "mail", email: "", sender: "", message: "", when: "now", sendOn: "", method: "bank" };

const listeners = new Set<() => void>();
let blocked: string | null = null;

function read(): string {
  try {
    return window.sessionStorage.getItem(KEY) ?? blocked ?? "";
  } catch {
    return blocked ?? "";
  }
}

function write(value: string | null) {
  blocked = null;
  try {
    if (value === null) window.sessionStorage.removeItem(KEY);
    else window.sessionStorage.setItem(KEY, value);
  } catch {
    blocked = value;
  }
  for (const l of listeners) l();
}

function parse(raw: string): GiftDraft {
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof GiftDraft, unknown>>;
    const text = (k: "email" | "sender" | "message" | "sendOn") => (typeof v[k] === "string" ? v[k] : "");
    return { amount: Number(v.amount) || 0, how: v.how === "link" ? "link" : "mail", email: text("email"), sender: text("sender"), message: text("message"), when: v.when === "day" ? "day" : "now", sendOn: text("sendOn"), method: v.method === "card" ? "card" : "bank" };
  } catch {
    return EMPTY;
  }
}

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
};

/** The draft, and a way to change a part of it. Empty on the server and in the first (hydrating) render. */
export function useGiftDraft(): [GiftDraft, (change: Partial<GiftDraft>) => void] {
  const draft = parse(useSyncExternalStore(subscribe, read, () => ""));
  return [draft, (change) => write(JSON.stringify({ ...draft, ...change }))];
}

export const forgetGiftDraft = () => write(null);
