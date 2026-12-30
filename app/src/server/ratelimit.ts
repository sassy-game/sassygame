import type { Q } from "@/db/client";
import { countOf, releaseSlot, takeSlot } from "./kv";
import { sha256 } from "./token";

/** The eight 16-bit groups of an IPv6 address (handles "::" and a trailing dotted IPv4); null when it is not one. */
function ipv6Groups(address: string): number[] | null {
  let a = address;
  const v4 = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(a);
  if (v4) {
    const o = v4.slice(1).map(Number);
    if (o.some((n) => n > 255)) return null;
    a = `${a.slice(0, v4.index)}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const halves = a.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string) => (part === "" ? [] : part.split(":").map((g) => (/^[0-9a-f]{1,4}$/i.test(g) ? parseInt(g, 16) : NaN)));
  const head = parse(halves[0]);
  const rest = halves.length === 2 ? parse(halves[1]) : [];
  if ([...head, ...rest].some(Number.isNaN)) return null;
  if (halves.length === 1) return head.length === 8 ? head : null;
  const gap = 8 - head.length - rest.length;
  return gap < 1 ? null : [...head, ...new Array<number>(gap).fill(0), ...rest];
}

/**
 * The rate-limit bucket of an address: IPv6 by its /64 (a visitor controls the whole block), an IPv4-mapped IPv6 address as IPv4,
 * anything else as it is.
 */
export function normalizeIp(raw: string): string {
  const ip = raw.trim().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  if (!ip.includes(":")) return ip;
  const g = ipv6Groups(ip);
  if (!g) return ip;
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
  return `${g.slice(0, 4).map((x) => x.toString(16)).join(":")}::/64`;
}

/** The visitor's bucket from x-forwarded-for (Vercel sets it to the real address); "local" when missing (dev). */
export function clientIp(headers: Pick<Headers, "get">): string {
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return ip ? normalizeIp(ip).slice(0, 64) : "local";
}

/** Limits per action: [slots, window in seconds]. */
export const LIMITS = {
  loginStartIp: [10, 10 * 60],
  /** Sign-in letters per address per day: the day's letters are few, and one visitor must not use them up for everyone. */
  loginStartIpDay: [30, 24 * 60 * 60],
  loginStartEmail: [4, 10 * 60],
  loginCodeIp: [20, 10 * 60],
  loginCodeEmail: [10, 10 * 60],
  /**
   * WRONG codes per address per day, whatever the IP: bounds guessing even as new sign-ins are issued. Someone else can use it up;
   * the owner then still signs in with the e-mail's link, which never checks it.
   */
  loginCodeEmailDay: [30, 24 * 60 * 60],
  checkoutIp: [20, 10 * 60],
  codeCheckIp: [30, 10 * 60],
  /**
   * Stars from players who are not signed in, per address per day: their phone's id is theirs to make up, so this is what
   * bounds how many one person can add. Plenty for a couple rating every game they play.
   */
  rateIp: [30, 24 * 60 * 60],
  /** Saved comments after the stars, per address per day (each one a write, signed in or not); the field asks for few. */
  commentIp: [40, 24 * 60 * 60],
  /** "Taganen lepingust" sent from one address of the network: the page is open to anyone, and each one is a letter. */
  withdrawIp: [10, 10 * 60],
  /**
   * Its confirmations in a day: asked for from one address of the network, and sent to one e-mail address. The statement
   * is written down all the same and its letter waits for a later morning, so nobody fills a stranger's inbox or uses up
   * the day's letters. A buyer's own count apart: strangers' statements in their name never hold up their letter.
   */
  withdrawIpDay: [20, 24 * 60 * 60],
  withdrawEmail: [5, 24 * 60 * 60],
  withdrawBuyer: [5, 24 * 60 * 60],
  /** "Saada proov mulle" in the admin, per admin per hour: each one is a letter of the day's count. */
  mailProof: [20, 60 * 60],
} as const satisfies Record<string, readonly [number, number]>;

export type LimitName = keyof typeof LIMITS;

const keyOf = async (name: LimitName, subject: string, hash?: boolean) => `rl:${name}:${hash ? await sha256(subject) : subject}`;

/** true = allowed (and counted). Keys never hold an address as it is: e-mails are hashed. */
export async function allow(db: Q, name: LimitName, subject: string, opts: { hash?: boolean } = {}): Promise<boolean> {
  const [limit, windowSec] = LIMITS[name];
  return takeSlot(db, await keyOf(name, subject, opts.hash), limit, windowSec);
}

/** Gives back a slot taken with allow(), for limits that count only some outcomes (a slot is taken first, so bursts cannot overrun). */
export async function giveBack(db: Q, name: LimitName, subject: string, opts: { hash?: boolean } = {}): Promise<void> {
  await releaseSlot(db, await keyOf(name, subject, opts.hash));
}

/** Is `name` used up for `subject`? Counts nothing: for limits that count only failures (see allow to count one). */
export async function usedUp(db: Q, name: LimitName, subject: string, opts: { hash?: boolean } = {}): Promise<boolean> {
  return (await countOf(db, await keyOf(name, subject, opts.hash))) >= LIMITS[name][0];
}
