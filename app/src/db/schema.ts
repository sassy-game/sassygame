// The whole database in one file. Texts shown to players are I18n jsonb ({ et, en, ru }); see src/i18n/field.ts.
// Money is integer cents (EUR). Times are timestamptz.

import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type { CampaignBlock } from "@/domain/campaign-blocks";
import type { I18n } from "@/i18n/field";

const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const i18n = (name: string) => jsonb(name).$type<I18n>().notNull().default({});

// ---------------------------------------------------------------- accounts

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Always lowercased and trimmed (src/domain/email.ts). */
    email: text("email").notNull(),
    name: text("name"),
    locale: text("locale").notNull().default("et"),
    /** When the person confirmed they are 18 or older (self-declared). */
    ageConfirmedAt: timestamp("age_confirmed_at", { withTimezone: true }),
    termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
    termsVersion: integer("terms_version"),
    /**
     * When the person asked for SASSYGAME's offers and news of new games by e-mail (the optional tick box at sign-in, or
     * the switch on the account page, Maria 20.12); null: no. Never ticked for them.
     */
    offersConsentAt: timestamp("offers_consent_at", { withTimezone: true }),
    /** In the "no more offers" link of a letter: whoever has it can stop or restart this person's offers, nothing else. */
    mailToken: uuid("mail_token").notNull().defaultRandom(),
    createdAt: created(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("users_email_key").on(t.email), uniqueIndex("users_mail_token_key").on(t.mailToken)],
);

/** One e-mail sign-in: a link token and a 6-digit code, both stored only as hashes. */
export const loginTokens = pgTable(
  "login_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    tokenHash: text("token_hash").notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    usedAt: timestamp("used_at", { withTimezone: true }),
    /**
     * Not used (21.12): the offers choice is read from the browser that asked for the sign-in, not kept with it (anyone can
     * ask for a sign-in for any address). Already in the shared database (migration 0005); drop it in a later change.
     */
    offers: boolean("offers").notNull().default(false),
    createdAt: created(),
  },
  (t) => [uniqueIndex("login_tokens_token_key").on(t.tokenHash), index("login_tokens_email_idx").on(t.email)],
);

/** A signed-in device. The cookie holds the session id; the table keeps only its hash. */
export const sessions = pgTable(
  "sessions",
  {
    idHash: text("id_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: created(),
    renewedAt: timestamp("renewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** Rate-limit counters and other short-lived values. */
export const kvEntries = pgTable(
  "kv_entries",
  {
    key: text("key").primaryKey(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("kv_entries_expires_idx").on(t.expiresAt)],
);

// ---------------------------------------------------------------- content

/** The three game worlds on the home screen. */
export const worldEnum = pgEnum("world", ["questions", "games", "room"]);

/**
 * How a pack is played (src/domain/game-kinds.ts):
 * - questions: question cards from light to deep (QUESTIONS)
 * - challenge: one deck of questions, choices and red deed ("task") cards (GAMES)
 * - surprise: mostly red deed cards (GAMES)
 * - this_or_that, guess: no longer used (Maria, 21.12; drizzle 0006 made their packs "challenge")
 * - scenarios: a collection of guided scenarios (GAME ROOM)
 */
export const packKindEnum = pgEnum("pack_kind", ["questions", "this_or_that", "guess", "challenge", "surprise", "scenarios"]);
export const statusEnum = pgEnum("content_status", ["draft", "published", "archived"]);

/** A product: a question pack, a game pack or a GAME ROOM collection. Bought as a whole. */
export const packs = pgTable(
  "packs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    world: worldEnum("world").notNull(),
    kind: packKindEnum("kind").notNull(),
    title: i18n("title"),
    tagline: i18n("tagline"),
    description: i18n("description"),
    /** Suggested situation or duration, e.g. "First date · 30–60 min". */
    usage: i18n("usage"),
    /** 1 (light) to 5 (most intense). */
    intensity: integer("intensity").notNull().default(1),
    /** 0 = free. */
    priceCents: integer("price_cents").notNull().default(0),
    coverKey: text("cover_key"),
    status: statusEnum("status").notNull().default("draft"),
    featured: boolean("featured").notNull().default(false),
    position: integer("position").notNull().default(0),
    /** How many cards a visitor may try before buying (0 = none). */
    previewCount: integer("preview_count").notNull().default(2),
    createdAt: created(),
    updatedAt: updated(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** When an admin last played the pack through to its end before it went live ("Proovi läbi"), and what it held then. */
    triedAt: timestamp("tried_at", { withTimezone: true }),
    triedHash: text("tried_hash"),
  },
  (t) => [
    uniqueIndex("packs_slug_key").on(t.slug),
    check("packs_intensity_range", sql`${t.intensity} between 1 and 5`),
    check("packs_price_nonneg", sql`${t.priceCents} >= 0`),
  ],
);

export const cardTypeEnum = pgEnum("card_type", ["question", "choice", "task", "guess", "challenge"]);

/**
 * One card of a pack.
 * - question: body
 * - choice: body (optional lead-in) + optionA + optionB, talked over
 * - task: a red deed card: body, and optionA + optionB when the player picks a side
 * - guess, challenge: no longer used (drizzle 0006 and 0005 turned them into question / choice and task)
 */
export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    packId: uuid("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    type: cardTypeEnum("type").notNull(),
    position: integer("position").notNull().default(0),
    /** 1 (light) to 5 (deep); question packs move from light to deep. */
    level: integer("level").notNull().default(1),
    body: i18n("body"),
    optionA: i18n("option_a"),
    optionB: i18n("option_b"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("cards_pack_idx").on(t.packId, t.position)],
);

/** One guided scenario of a GAME ROOM collection. */
export const scenarios = pgTable(
  "scenarios",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    packId: uuid("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    position: integer("position").notNull().default(0),
    title: i18n("title"),
    tagline: i18n("tagline"),
    /** The story text that makes them want to try it. */
    intro: i18n("intro"),
    /** What you need: props, setting. */
    setup: i18n("setup"),
    /** The rules, one per line. */
    rules: i18n("rules"),
    /** The scenario's text: one I18n text since 26.12; an older one has a part for each of its steps (scenarioText). */
    steps: jsonb("steps").$type<I18n[]>().notNull().default([]),
    /** How long it takes, in minutes (STARTER: 10–30). Null = it does not say. (A timer until 26.12, hence the name.) */
    timerMinMinutes: integer("timer_min_minutes"),
    timerMaxMinutes: integer("timer_max_minutes"),
    coverKey: text("cover_key"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [uniqueIndex("scenarios_pack_slug_key").on(t.packId, t.slug), index("scenarios_pack_idx").on(t.packId, t.position)],
);

// ---------------------------------------------------------------- player data

export const entitlementSourceEnum = pgEnum("entitlement_source", ["purchase", "free", "admin"]);

/** A pack a person owns. */
export const entitlements = pgTable(
  "entitlements",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    packId: uuid("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    source: entitlementSourceEnum("source").notNull(),
    orderId: uuid("order_id"),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.packId] })],
);

/** Saved for later; may be packs the person has not bought. */
export const favourites = pgTable(
  "favourites",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    packId: uuid("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.packId] })],
);

/** "Recently played" and where to continue. */
export const plays = pgTable(
  "plays",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    packId: uuid("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    /** Index of the next card (or scenario) to show. */
    position: integer("position").notNull().default(0),
    lastPlayedAt: timestamp("last_played_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.packId] }), index("plays_recent_idx").on(t.userId, t.lastPlayedAt)],
);

/**
 * Stars a player gave a game at its end (1 to 5): a deck, or one scenario of a Game Room. One per player and game; a
 * new tap replaces it. Signed-in players are counted by their account (gone with it), anyone else by a random id kept
 * on their phone (`device`). Nothing else about the player is kept.
 */
export const ratings = pgTable(
  "ratings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    packId: uuid("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "cascade" }),
    /** The scenario played (a Game Room); null for a deck of cards. */
    scenarioId: uuid("scenario_id").references(() => scenarios.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    device: text("device"),
    /** Who rated, as one key for "one per player": "u:<user id>" or "d:<device>". */
    rater: text("rater").notNull(),
    stars: integer("stars").notNull(),
    /** A few words the player chose to add after the stars (up to 500 characters); only the admin sees them. */
    comment: text("comment"),
    commentedAt: timestamp("commented_at", { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("ratings_deck_rater_key").on(t.packId, t.rater).where(sql`${t.scenarioId} is null`),
    uniqueIndex("ratings_scenario_rater_key").on(t.scenarioId, t.rater).where(sql`${t.scenarioId} is not null`),
    index("ratings_pack_idx").on(t.packId),
    check("ratings_stars_range", sql`${t.stars} between 1 and 5`),
    check("ratings_one_rater", sql`(${t.userId} is null) <> (${t.device} is null)`),
    check("ratings_comment_length", sql`char_length(${t.comment}) <= 500`),
  ],
);

// ---------------------------------------------------------------- sales

/** A creator (influencer, podcast) with a personal link and usually a discount code. Commissions are paid by hand. */
export const creators = pgTable(
  "creators",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** The link: https://<site>/r/<slug>. */
    slug: text("slug").notNull(),
    email: text("email"),
    commissionPercent: integer("commission_percent").notNull().default(10),
    active: boolean("active").notNull().default(true),
    note: text("note"),
    createdAt: created(),
  },
  (t) => [uniqueIndex("creators_slug_key").on(t.slug), check("creators_commission_range", sql`${t.commissionPercent} between 0 and 100`)],
);

export const discountCodes = pgTable(
  "discount_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stored uppercase. */
    code: text("code").notNull(),
    /** Exactly one of percentOff / amountOffCents is set. */
    percentOff: integer("percent_off"),
    amountOffCents: integer("amount_off_cents"),
    creatorId: uuid("creator_id").references(() => creators.id, { onDelete: "set null" }),
    active: boolean("active").notNull().default(true),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    /** Null = unlimited. Counted from paid orders. */
    maxUses: integer("max_uses"),
    /** A personal code (a reminder's discount): only this person can use it, and only for this pack. Null: anyone, any pack. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    packId: uuid("pack_id").references(() => packs.id, { onDelete: "cascade" }),
    note: text("note"),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("discount_codes_code_key").on(t.code),
    index("discount_codes_user_idx").on(t.userId),
    check(
      "discount_codes_one_kind",
      sql`(${t.percentOff} is not null and ${t.amountOffCents} is null and ${t.percentOff} between 1 and 100)
        or (${t.percentOff} is null and ${t.amountOffCents} is not null and ${t.amountOffCents} > 0)`,
    ),
  ],
);

export const orderStatusEnum = pgEnum("order_status", ["pending", "paid", "failed", "cancelled", "refunded"]);

/** One purchase attempt: of one pack (packId), or of the bundle "Kolm maailma" (packId null, its packs in order_packs). */
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** What Montonio sees as merchant reference: <prefix><number>. */
    reference: text("reference").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    /** Kept when the account is deleted: the books need it. */
    email: text("email").notNull(),
    /**
     * What was bought: "packs" (one pack, or the bundle's three), "present" (the same for someone else: see presents) or
     * "gift_card" (the card itself is in gift_cards).
     */
    kind: text("kind").$type<"packs" | "present" | "gift_card">().notNull().default("packs"),
    /** Null for a bundle order (drizzle 0007), whose packs are in order_packs, and for a gift card. */
    packId: uuid("pack_id").references(() => packs.id, { onDelete: "restrict" }),
    priceCents: integer("price_cents").notNull(),
    discountCents: integer("discount_cents").notNull().default(0),
    /** What the payment provider takes: the price less the discount and what a gift card pays. */
    amountCents: integer("amount_cents").notNull(),
    /** The part a gift card pays; taken from the card when the order is paid (domain/gift-cards.ts). */
    giftCardId: uuid("gift_card_id").references((): AnyPgColumn => giftCards.id, { onDelete: "set null" }),
    giftCardCents: integer("gift_card_cents").notNull().default(0),
    discountCodeId: uuid("discount_code_id").references(() => discountCodes.id, { onDelete: "set null" }),
    discountCode: text("discount_code"),
    creatorId: uuid("creator_id").references(() => creators.id, { onDelete: "set null" }),
    status: orderStatusEnum("status").notNull().default("pending"),
    provider: text("provider").notNull(),
    providerOrderId: text("provider_order_id"),
    locale: text("locale").notNull().default("et"),
    /**
     * When the buyer ticked "open it right away, I then have no 14-day right to return it" (the checkout asks it for
     * everything that costs money). The purchase letter repeats it: the law wants both. Null on orders from before 26.12.
     */
    immediateAccessAt: timestamp("immediate_access_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("orders_reference_key").on(t.reference),
    index("orders_user_idx").on(t.userId),
    index("orders_creator_idx").on(t.creatorId, t.status),
    index("orders_gift_card_idx").on(t.giftCardId),
    check("orders_amount_nonneg", sql`${t.amountCents} >= 0`),
    check("orders_gift_card_nonneg", sql`${t.giftCardCents} >= 0`),
  ],
);

/** The packs of a bundle order, each with its own price when it was bought (what the buyer would have paid separately). */
export const orderPacks = pgTable(
  "order_packs",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    packId: uuid("pack_id")
      .notNull()
      .references(() => packs.id, { onDelete: "restrict" }),
    priceCents: integer("price_cents").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orderId, t.packId] }), index("order_packs_pack_idx").on(t.packId)],
);

// ---------------------------------------------------------------- e-mails

export const mailStatusEnum = pgEnum("mail_status", ["sending", "sent", "failed", "skipped"]);

/**
 * Gift cards: bought in the store or given by the owner. A bought one is written down with its pending order and works
 * from the moment that is paid (`activatedAt`); never paid, it is deleted after two weeks (the daily sweep).
 */
export const giftCards = pgTable(
  "gift_cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** "SG-7KQ4-M9XP": whoever has it can spend it. Never in a log or an address. */
    code: text("code").notNull(),
    /**
     * The order it was bought with (or the present's, when the card stands in for a game its receiver already had);
     * null when the owner gave it.
     */
    orderId: uuid("order_id").references((): AnyPgColumn => orders.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    /** What is left on it. */
    balanceCents: integer("balance_cents").notNull(),
    recipientEmail: text("recipient_email").notNull(),
    senderName: text("sender_name").notNull(),
    message: text("message"),
    locale: text("locale").notNull().default("et"),
    /** The day its letter goes out; null: at once. */
    sendAt: timestamp("send_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Taken back: its order was refunded, or the owner cancelled it. */
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    /** The owner's own note. */
    note: text("note"),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("gift_cards_code_key").on(t.code),
    uniqueIndex("gift_cards_order_key").on(t.orderId),
    check("gift_cards_amount", sql`${t.amountCents} > 0 and ${t.balanceCents} between 0 and ${t.amountCents}`),
  ],
);

/**
 * Presents: a pack or the bundle bought for someone else (what it holds is the order's packs). Written down with its
 * pending order; its link works from the moment that is paid (`activatedAt`), once, for a year. Never paid, it is
 * deleted after two weeks (the daily sweep).
 */
export const presents = pgTable(
  "presents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The secret in its link: whoever opens it first gets the packs. Never in a log. */
    token: text("token").notNull(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    /** Who the letter goes to; null: the buyer passes the link on. */
    recipientEmail: text("recipient_email"),
    senderName: text("sender_name").notNull(),
    message: text("message"),
    locale: text("locale").notNull().default("et"),
    /** The day its letter goes out; null: at once. */
    sendAt: timestamp("send_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }),
    /** Null with `openedAt` set: that account was deleted later. */
    openedBy: uuid("opened_by").references(() => users.id, { onDelete: "set null" }),
    /** Its order was refunded. */
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    createdAt: created(),
  },
  (t) => [uniqueIndex("presents_token_key").on(t.token), uniqueIndex("presents_order_key").on(t.orderId), index("presents_opened_by_idx").on(t.openedBy)],
);

/** What each paid order took from a gift card, and when a refund put it back. */
export const giftCardUses = pgTable(
  "gift_card_uses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => giftCards.id, { onDelete: "restrict" }),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    createdAt: created(),
    returnedAt: timestamp("returned_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("gift_card_uses_order_key").on(t.orderId), index("gift_card_uses_card_idx").on(t.cardId)],
);

/**
 * "Taganen lepingust": a buyer's statement that they withdraw from a purchase (VÕS § 56⁴), as they sent it. Nothing here
 * gives money back: the owner reads it and refunds by hand. Kept when the account is deleted, like the order.
 */
export const withdrawals = pgTable(
  "withdrawals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** What the buyer typed to say which purchase: an order number, or their own words. */
    contract: text("contract").notNull(),
    /** Where the confirmation goes. */
    email: text("email").notNull(),
    locale: text("locale").notNull().default("et"),
    /** The order the shop found in those words; null when there is none. */
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }),
    /** Whether that order could still be withdrawn from when this came, and until when (domain/withdrawals.ts). */
    right: text("right_state").$type<"yes" | "late" | "opened" | "unpaid" | "refunded" | "unknown">().notNull(),
    rightUntil: timestamp("right_until", { withTimezone: true }),
    /** When the buyer sent it: in time counts by this moment. */
    createdAt: created(),
    /** When the confirmation letter went out. */
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    /** When the owner was done with it. */
    handledAt: timestamp("handled_at", { withTimezone: true }),
    /** The owner's own note. */
    note: text("note"),
  },
  (t) => [index("withdrawals_open_idx").on(t.handledAt, t.createdAt), index("withdrawals_order_idx").on(t.orderId)],
);

/**
 * One row per letter the shop sends by itself: so that none goes out twice (`key`), one that failed is tried again, and
 * the owner sees how many went out. No address and no text is kept.
 */
export const mailLog = pgTable(
  "mail_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** What this letter is about, once: "order:<id>". */
    key: text("key").notNull(),
    kind: text("kind").notNull(),
    status: mailStatusEnum("status").notNull().default("sending"),
    attempts: integer("attempts").notNull().default(1),
    createdAt: created(),
    updatedAt: updated(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("mail_log_key").on(t.key), index("mail_log_kind_idx").on(t.kind, t.sentAt)],
);

export const campaignStatusEnum = pgEnum("campaign_status", ["draft", "sending", "sent", "stopped"]);

/**
 * A letter the owner writes herself (admin, Kirjad): an offer or a new game, to everyone who asked for offers. A draft
 * until she sends it; then it cannot be changed, and goes out over as many mornings as the day's limit needs. Who got it
 * is in mail_log ("campaign:<id>:<user id>").
 */
export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    subject: i18n("subject"),
    /** The line under the subject in the inbox. */
    preheader: i18n("preheader"),
    blocks: jsonb("blocks").$type<CampaignBlock[]>().notNull().default([]),
    status: campaignStatusEnum("status").notNull().default("draft"),
    /** When she sent it. Only people who had asked for offers by then get it. */
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** How many people it was for when it was sent, and how many letters have gone. */
    recipients: integer("recipients").notNull().default(0),
    sentCount: integer("sent_count").notNull().default(0),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [index("campaigns_status_idx").on(t.status, t.startedAt)],
);

// ---------------------------------------------------------------- journal and pages

/** THE SASSY JOURNAL. */
export const posts = pgTable(
  "posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull(),
    title: i18n("title"),
    excerpt: i18n("excerpt"),
    /** Plain text, paragraphs split by a blank line; "## " starts a heading. */
    body: i18n("body"),
    coverKey: text("cover_key"),
    authorName: text("author_name"),
    /** Packs the article leads to. */
    relatedPackIds: jsonb("related_pack_ids").$type<string[]>().notNull().default([]),
    status: statusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [uniqueIndex("posts_slug_key").on(t.slug), index("posts_published_idx").on(t.status, t.publishedAt)],
);

/** Keyed text pages: terms, privacy, refunds. */
export const pages = pgTable("pages", {
  key: text("key").primaryKey(),
  title: i18n("title"),
  body: i18n("body"),
  version: integer("version").notNull().default(1),
  updatedAt: updated(),
});

/** Site-wide settings, one jsonb value per key. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updated(),
});
