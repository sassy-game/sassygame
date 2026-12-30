import type { Locale } from "@/i18n/config";

// Every public URL in one place, so pages link to each other the same way. Admin URLs are plain "/admin/…".

export const routes = {
  home: (l: Locale) => `/${l}`,
  world: (l: Locale, world: "questions" | "games" | "room") => `/${l}/${world}`,
  store: (l: Locale) => `/${l}/store`,
  pack: (l: Locale, slug: string) => `/${l}/packs/${slug}`,
  play: (l: Locale, slug: string) => `/${l}/play/${slug}`,
  /** A scenario pack's list, past the "every game is voluntary" question that comes first (play/[slug]). */
  playAgreed: (l: Locale, slug: string) => `/${l}/play/${slug}?agreed=1`,
  scenario: (l: Locale, slug: string, scenario: string) => `/${l}/play/${slug}/${scenario}`,
  /** `code`: a discount code to fill in (a letter's button); never a gift card's, which is money. */
  checkout: (l: Locale, slug: string, code?: string) => `/${l}/checkout/${slug}${code ? `?code=${encodeURIComponent(code)}` : ""}`,
  /** The bundle "Kolm maailma": the choice (optionally one pack picked already) and its checkout with the three picks. */
  bundle: (l: Locale, pick?: string) => `/${l}/store/bundle${pick ? `?pack=${encodeURIComponent(pick)}` : ""}`,
  /** The same choice for a present: the packs the giver has themselves can be picked too. */
  bundleForPresent: (l: Locale, picks?: Readonly<Record<string, string>>) => `/${l}/store/bundle?${new URLSearchParams({ for: "present", ...picks })}`,
  /** Its checkout: one pack per world, as the choice's form sends them (?questions=…&games=…&room=…). */
  bundleCheckout: (l: Locale, picks?: Readonly<Record<string, string>>) => `/${l}/checkout/bundle${picks ? `?${new URLSearchParams(picks)}` : ""}`,
  /** Giving a pack, or the bundle's three picks, to someone: the form that buys it. */
  givePack: (l: Locale, slug: string) => `/${l}/packs/${slug}/gift`,
  giveBundle: (l: Locale, picks?: Readonly<Record<string, string>>) => `/${l}/store/bundle/gift${picks ? `?${new URLSearchParams(picks)}` : ""}`,
  /** Where a present's link leads. `accept`: they pressed "accept" before signing in, so it opens by itself after it. */
  present: (l: Locale, token: string, accept = false) => `/${l}/gift/${token}${accept ? "?accept=1" : ""}`,
  /** Buying a gift card. */
  giftCard: (l: Locale) => `/${l}/gift-card`,
  checkoutReturn: (l: Locale) => `/${l}/checkout/return`,
  /** The test payment page (PAYMENT_PROVIDER=mock only). `method`: the way of paying it shows as chosen. */
  checkoutMock: (l: Locale, reference: string, method?: string) => `/${l}/checkout/mock/${encodeURIComponent(reference)}${method ? `?method=${encodeURIComponent(method)}` : ""}`,
  my: (l: Locale) => `/${l}/my`,
  account: (l: Locale) => `/${l}/account`,
  /** Stops the offers without signing in (the link at the foot of an offer letter). */
  offers: (l: Locale, token?: string) => `/${l}/offers${token ? `?t=${encodeURIComponent(token)}` : ""}`,
  /** "Taganen lepingust": `ref` fills in the order's number (a purchase letter's link, Konto). */
  withdraw: (l: Locale, ref?: string) => `/${l}/withdraw${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`,
  login: (l: Locale, next?: string) => `/${l}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`,
  journal: (l: Locale) => `/${l}/journal`,
  post: (l: Locale, slug: string) => `/${l}/journal/${slug}`,
  legal: (l: Locale, key: "terms" | "privacy" | "refunds") => `/${l}/legal/${key}`,
  install: (l: Locale) => `/${l}/install`,
} as const;
