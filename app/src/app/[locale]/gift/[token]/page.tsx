import type { Metadata } from "next";
import Link from "next/link";
import { EmojiText } from "@/components/content/emoji-text";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { UnderBar } from "@/components/site/under-bar";
import { BundleFan } from "@/components/store/bundle";
import { GiftCardPicture } from "@/components/store/gift-card";
import { getDb } from "@/db/client";
import { loadBundleSettings } from "@/domain/bundle";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import { giftCardOfOrder } from "@/domain/gift-cards";
import { givenPackIds, packsOfPresent, presentByToken, presentState } from "@/domain/presents";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPriceShort } from "@/lib/money";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { CopyLink } from "../_shared/copy-link";
import styles from "../_shared/present.module.css";
import { AcceptForm } from "./accept-form";
import { acceptPresentAction } from "./actions";

type Params = Promise<{ locale: string; token: string }>;

// The address is the present's key: it never goes to another site ("no-referrer" would break the form), is never indexed,
// and a chat's picture of the link does not say which game it is.
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").store.present.openTitle, referrer: "same-origin", robots: { index: false } };
}

/** Longer names than this get the smaller size: two lines at most on a phone. */
const LONG_TITLE = 14;

/**
 * Where a present's link leads (canvas page b9): who gave it, what it is, their words, and one button. Once opened, the
 * same address is the receiver's own page about it; for anyone else it says that it has been opened.
 */
export default async function PresentPage({ params, searchParams }: { params: Params; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await params;
  const locale = await pageLocale(params);
  const { accept } = await searchParams;
  const db = getDb();
  const [present, user] = await Promise.all([presentByToken(db, token), currentUser()]);
  const t = getDict(locale);
  const p = t.store.present;
  const state = present ? presentState(present) : "unknown";
  const mine = state === "opened" && !!user && present?.openedBy === user.id;

  if (!present || !(state === "ready" || mine)) {
    const [title, lead] =
      state === "opened" ? [p.taken, p.takenLead] : state === "voided" ? [p.voided, p.voidedLead] : state === "expired" ? [p.expired, p.expiredLead] : [p.unknown, p.unknownLead];
    return (
      <div className={`sg-narrow sg-glow ${styles.gone}`}>
        <h1>{title}</h1>
        <p className="sg-lead">{lead}</p>
        {state === "opened" && !user ? (
          <Link href={routes.login(locale, routes.present(locale, token))} className="sg-btn sg-btn--primary">
            {t.common.nav.signIn}
          </Link>
        ) : (
          <Link href={routes.store(locale)} className="sg-btn sg-btn--primary">
            {t.common.nav.store}
          </Link>
        )}
      </div>
    );
  }

  const { order, packs } = await packsOfPresent(db, present);
  const names = packs.map((x) => pick(x.title, locale));
  const one = packs.length === 1 ? packs[0] : null;
  const title = one ? names[0] : pick((await loadBundleSettings(db)).title, locale);
  const from = fill(p.from, { name: present.senderName });

  if (mine) {
    const [given, card] = await Promise.all([givenPackIds(db, order.id, user.id), giftCardOfOrder(db, order.id)]);
    const fresh = packs.filter((x) => given.has(x.id));
    if (card) {
      return (
        <div className={`sg-narrow sg-glow ${styles.gone}`}>
          <p className={styles.from}>{from}</p>
          <h1>{p.mine}</h1>
          <p className="sg-lead">
            <EmojiText text={one ? p.cardOne : fresh.length ? fill(p.cardSome, { packs: fresh.map((x) => pick(x.title, locale)).join(", ") }) : p.cardAll} />
          </p>
          <div className={styles.card}>
            <GiftCardPicture amount={formatPriceShort(card.amountCents, locale)} label={t.store.gift.card} />
            <CopyLink value={card.code} label={t.store.gift.card} copy={p.copy} copied={p.copied} />
            <p className={styles.small}>{p.cardNote}</p>
          </div>
          <div className={styles.buttons}>
            <Link href={routes.store(locale)} className="sg-btn sg-btn--primary">
              {p.choose}
            </Link>
            <Link href={routes.my(locale)} className="sg-btn sg-btn--ghost">
              {t.common.nav.myGames}
            </Link>
          </div>
        </div>
      );
    }
    return (
      <Shown packs={packs} title={title} from={p.mine} worlds={t.common.worlds}>
        <p className="sg-lead">{one ? p.mineOne : p.mineThree}</p>
        {one ? null : <Names names={names} />}
        <div className={styles.buttons}>
          {one ? (
            <Link href={routes.play(locale, one.slug)} className="sg-btn sg-btn--primary">
              {p.play}
            </Link>
          ) : null}
          <Link href={routes.my(locale)} className={`sg-btn ${one ? "sg-btn--ghost" : "sg-btn--primary"}`}>
            {t.common.nav.myGames}
          </Link>
        </div>
      </Shown>
    );
  }

  const own = !!user && order.userId === user.id;
  return (
    <Shown packs={packs} title={title} from={from} worlds={t.common.worlds}>
      {one ? null : <Names names={names} />}
      {present.message ? <p className={styles.quote}>{fill(p.quote, { text: present.message })}</p> : null}
      {own ? <p className="sg-note">{p.own}</p> : null}
      <AcceptForm
        action={acceptPresentAction.bind(null, locale, present.token)}
        // never by itself for the one who bought it: they may have pressed it before knowing what it does
        auto={accept === "1" && !!user && !own}
        t={{ accept: p.accept, working: t.store.checkout.working, error: p.error }}
      />
      <p className={styles.small}>{user ? fill(p.account, { email: user.email }) : p.signIn}</p>
      <p className={styles.small}>{one ? p.hadOne : p.hadThree}</p>
    </Shown>
  );
}

const Names = ({ names }: { names: string[] }) => (
  <p className={styles.from}>
    <EmojiText text={names.join(", ")} />
  </p>
);

/** The present itself: a pack's photo under the top bar with its name over the photo's foot, or the bundle's hand of three. */
function Shown({
  packs,
  title,
  from,
  worlds,
  children,
}: {
  packs: Awaited<ReturnType<typeof packsOfPresent>>["packs"];
  title: string;
  from: string;
  worlds: Record<(typeof WORLD_OF_KIND)[keyof typeof WORLD_OF_KIND], { title: string }>;
  children: React.ReactNode;
}) {
  const one = packs.length === 1;
  return (
    <div className={styles.open} data-world={one ? WORLD_OF_KIND[packs[0].kind] : undefined}>
      {one ? (
        <div className={styles.hero}>
          <Photo photo={packPhoto(packs[0])} className={styles.heroPhoto} sizes="100vw" priority />
        </div>
      ) : null}
      <div className={`sg-narrow ${styles.words} ${one ? "" : `sg-glow ${styles.threeWords}`}`}>
        {one ? <UnderBar /> : null}
        {one ? null : <BundleFan cards={packs.map((x) => ({ world: worlds[WORLD_OF_KIND[x.kind]].title, photo: packPhoto(x) }))} />}
        <p className={styles.from}>{from}</p>
        <h1 className={`sg-title ${styles.title}`} data-long={title.length > LONG_TITLE || undefined}>
          <EmojiText text={title} />
        </h1>
        {children}
      </div>
    </div>
  );
}
