import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LockIcon } from "@/components/play/end-screen";
import { scenarioPhoto } from "@/components/photo/photos";
import { PlayBar } from "@/components/play/play-bar";
import styles from "@/components/play/play.module.css";
import { ScenarioPlayer } from "@/components/play/scenario-player";
import { TryBar } from "@/components/play/try-bar";
import { TryDone } from "@/components/play/try-done";
import { isPlayable, previewSlice } from "@/domain/play/preview";
import { durationOf } from "@/domain/play/duration";
import { lines, scenarioText } from "@/domain/play/text";
import { fingerprint } from "@/domain/play/tried";
import { isLocale, type Locale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { commentGame, markTried, rateGame, savePosition } from "../../_lib/actions";
import { PackWorld } from "../../_lib/frame";
import { loadPlay, loadScenarios } from "../../_lib/load";

type Params = Promise<{ locale: string; slug: string; scenario: string }>;

/** The pack, the scenario and its index, or null for an unknown pack or scenario (or a pack that is not GAME ROOM). */
async function load(slug: string, scenarioSlug: string) {
  const data = await loadPlay(slug);
  if (!data || data.pack.kind !== "scenarios") return null;
  const all = await loadScenarios(data.pack.id);
  const index = all.findIndex((s) => s.slug === scenarioSlug);
  if (index < 0) return null;
  return { ...data, all, index, scenario: all[index], playable: isPlayable(index, data.access) };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug, scenario } = await params;
  const l: Locale = isLocale(locale) ? locale : "et";
  const data = await load(slug, scenario);
  if (!data) return {};
  const title = data.playable ? `${pick(data.scenario.title, l)} · ${pick(data.pack.title, l)}` : pick(data.pack.title, l);
  return { title };
}

/** One guided scenario. A locked one (a preview) shows only the way to the pack page: none of its texts are sent. */
export default async function ScenarioPage({ params }: { params: Params }) {
  const { locale: raw, slug, scenario: scenarioSlug } = await params;
  const locale = raw as Locale;
  const data = await load(slug, scenarioSlug);
  if (!data) notFound();
  const { pack, access, all, index, scenario, user } = data;
  const t = getDict(locale).game;
  const packHref = routes.pack(locale, pack.slug);
  const collectionHref = routes.playAgreed(locale, pack.slug);

  if (!data.playable) {
    return (
      <PackWorld pack={pack}>
        <div className={styles.screen}>
          <PlayBar exitHref={packHref} t={t} />
          <div className={styles.stage}>
            <section className={`${styles.card} ${styles.endCard}`} data-variant="locked" aria-labelledby="locked-title">
              <div className={styles.cardTop}>
                <LockIcon />
              </div>
              <div className={styles.cardBody}>
                <h1 id="locked-title" className={styles.endTitle}>
                  {t.scenarios.lockedTitle}
                </h1>
                <p className={styles.endText}>{t.scenarios.lockedText}</p>
              </div>
              <div className={styles.endActions}>
                <Link href={packHref} className="sg-btn sg-btn--primary sg-btn--block">
                  {t.locked.cta}
                </Link>
                <Link href={collectionHref} className="sg-btn sg-btn--glass sg-btn--block">
                  {t.scenarios.all}
                </Link>
              </div>
            </section>
          </div>
        </div>
      </PackWorld>
    );
  }

  const { playable, lockedCount } = previewSlice(all, access);
  const after = playable[index + 1];
  // an admin playing a pack that is not live yet is trying it ("Proovi läbi"): every scenario played to its end counts
  const trying = !!user?.isAdmin && pack.status !== "published";
  const editHref = `/admin/packs/${pack.id}`;
  const fp = trying ? fingerprint(pack, all) : "";
  const parts = trying ? all.map((s) => ({ key: s.slug, title: pick(s.title, "et"), href: routes.scenario(locale, pack.slug, s.slug) })) : [];
  return (
    <PackWorld pack={pack} photo={scenarioPhoto(scenario)}>
      {trying ? <TryBar locale={locale} editHref={editHref} /> : null}
      <ScenarioPlayer
        key={scenario.id}
        index={index}
        title={pick(scenario.title, locale)}
        tagline={pick(scenario.tagline, locale)}
        intro={pick(scenario.intro, locale)}
        setup={pick(scenario.setup, locale)}
        rules={lines(pick(scenario.rules, locale))}
        text={scenarioText(scenario.steps.map((s) => pick(s, locale)))}
        duration={durationOf(scenario.timerMinMinutes, scenario.timerMaxMinutes)}
        packHref={packHref}
        collectionHref={collectionHref}
        next={after ? { href: routes.scenario(locale, pack.slug, after.slug), title: pick(after.title, locale) } : null}
        lockedAfter={lockedCount}
        t={t}
        saveAction={user && !trying ? savePosition.bind(null, pack.slug) : null}
        rate={{
          game: `${pack.slug}/${scenario.slug}`,
          actions: trying ? null : { rate: rateGame.bind(null, pack.slug, scenario.slug), comment: commentGame.bind(null, pack.slug, scenario.slug) },
        }}
        doneNote={trying ? <TryDone key="try" fp={fp} part={scenario.slug} parts={parts} mark={markTried.bind(null, pack.slug, fp)} editHref={editHref} /> : undefined}
      />
    </PackWorld>
  );
}
