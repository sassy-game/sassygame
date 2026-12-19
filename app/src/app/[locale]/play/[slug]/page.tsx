import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { scenarioPhoto } from "@/components/photo/photos";
import { ScenarioCollection } from "@/components/play/scenario-collection";
import { Player } from "@/components/play/player";
import { TryBar } from "@/components/play/try-bar";
import { TryDone } from "@/components/play/try-done";
import { getDb } from "@/db/client";
import { cardsOf } from "@/domain/packs";
import { toPlayCard } from "@/domain/play/cards";
import { previewSlice } from "@/domain/play/preview";
import { sitePhotosOrDefault } from "@/domain/site-photos";
import { timerBounds } from "@/domain/play/timer";
import { fingerprint } from "@/domain/play/tried";
import { isLocale, type Locale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { commentGame, markTried, rateGame, savePosition } from "../_lib/actions";
import { PackWorld } from "../_lib/frame";
import { loadPlay, loadScenarios } from "../_lib/load";

type Params = Promise<{ locale: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const l: Locale = isLocale(locale) ? locale : "et";
  const data = await loadPlay(slug);
  if (!data) return {};
  return { title: `${pick(data.pack.title, l)} · ${getDict(l).game.title}` };
}

/** Plays a pack by its kind; a GAME ROOM pack shows its collection of scenarios. Locked cards never leave the server. */
export default async function PlayPage({ params }: { params: Params }) {
  const { locale: raw, slug } = await params;
  const locale = raw as Locale;
  const data = await loadPlay(slug);
  if (!data) notFound();
  const { pack, access, saved, user } = data;
  const t = getDict(locale).game;
  const packHref = routes.pack(locale, pack.slug);
  // an admin playing a pack that is not live yet is trying it ("Proovi läbi"): a bar says so, nothing is saved as play
  const trying = !!user?.isAdmin && pack.status !== "published";
  const editHref = `/admin/packs/${pack.id}`;
  const tryBar = trying ? <TryBar locale={locale} editHref={editHref} /> : null;

  if (pack.kind === "scenarios") {
    const { playable, lockedCount } = previewSlice(await loadScenarios(pack.id), access);
    return (
      <PackWorld pack={pack} ground="hero">
        {tryBar}
        <ScenarioCollection
          kicker={getDict(locale).landing.worlds.kicker.room}
          title={pick(pack.title, locale)}
          tagline={pick(pack.tagline, locale)}
          tiles={playable.map((s) => ({
            href: routes.scenario(locale, pack.slug, s.slug),
            title: pick(s.title, locale),
            tagline: pick(s.tagline, locale),
            timer: timerBounds(s.timerMinMinutes, s.timerMaxMinutes),
            photo: scenarioPhoto(s),
          }))}
          lockedCount={lockedCount}
          continueAt={saved !== null && saved < playable.length ? saved : null}
          packHref={packHref}
          t={t}
        />
      </PackWorld>
    );
  }

  const db = getDb();
  const [all, photos] = await Promise.all([cardsOf(db, pack.id), sitePhotosOrDefault(db)]);
  const { playable, lockedCount } = previewSlice(all, access);
  const fp = trying ? fingerprint(pack, all) : "";
  return (
    <PackWorld pack={pack}>
      {tryBar}
      <Player
        key={pack.id}
        kind={pack.kind}
        slug={pack.slug}
        title={pick(pack.title, locale)}
        tagline={pick(pack.tagline, locale)}
        cards={playable.map((c) => toPlayCard(c, locale))}
        lockedCount={lockedCount}
        saved={saved}
        packHref={packHref}
        t={t}
        saveAction={user && !trying ? savePosition.bind(null, pack.slug) : null}
        taskPhoto={photos.task}
        rate={
          lockedCount === 0
            ? { actions: trying ? null : { rate: rateGame.bind(null, pack.slug, null), comment: commentGame.bind(null, pack.slug, null) } }
            : undefined
        }
        endNote={trying ? <TryDone key="try" fp={fp} part="deck" parts={[{ key: "deck", title: "", href: "" }]} mark={markTried.bind(null, pack.slug, fp)} editHref={editHref} /> : undefined}
      />
    </PackWorld>
  );
}
