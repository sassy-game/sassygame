"use client";

import { useState, useSyncExternalStore } from "react";
import { installState, promptInstall, subscribeInstall, type InstallState } from "@/components/content/install-prompt";
import type { Dict } from "@/i18n/dict";
import { AndroidAdd, AndroidDone, AndroidMenu, IosAdd, IosDone, IosShare } from "./illustrations";
import styles from "./install.module.css";

type Texts = Dict["landing"]["install"];
type Platform = "ios" | "android" | "other";

const never = () => () => {};

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; the touch screen gives it away.
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

const STANDALONE = "(display-mode: standalone)";
const isStandalone = () => window.matchMedia(STANDALONE).matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
function onDisplayModeChange(cb: () => void) {
  const mq = window.matchMedia(STANDALONE);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/**
 * The install steps for iPhone (Safari: Share → Add to Home Screen) and Android (Chrome: the browser's own install offer when
 * there is one, else the menu steps). The visitor's own platform comes first; the other stays below it.
 */
export function InstallGuide({ t }: { t: Texts }) {
  const platform = useSyncExternalStore(never, detectPlatform, (): Platform => "other");
  const standalone = useSyncExternalStore(onDisplayModeChange, isStandalone, () => false);
  const offer = useSyncExternalStore(subscribeInstall, installState, (): InstallState => "unavailable");
  const [busy, setBusy] = useState(false);

  async function install() {
    setBusy(true);
    try {
      await promptInstall();
    } finally {
      setBusy(false);
    }
  }

  const quick =
    offer === "unavailable" ? null : (
      <div className={styles.quick}>
        {offer === "ready" ? (
          <>
            <div>
              <p className={styles.quickTitle}>{t.quick.title}</p>
              <p className={styles.quickText}>{t.quick.text}</p>
            </div>
            <button type="button" className="sg-btn sg-btn--primary" onClick={install} disabled={busy}>
              {t.quick.button}
            </button>
          </>
        ) : (
          <p className={styles.quickTitle} role="status">
            {t.quick.done}
          </p>
        )}
      </div>
    );

  const ios = (
    <PlatformSection key="ios" id="ios" title={t.ios.title} browser={t.ios.browser} mine={platform === "ios"} mineLabel={t.yourDevice} stepsLabel={t.steps}>
      <Step art={<IosShare />}>
        {t.ios.share}
        <span className={styles.hint}>{t.ios.shareHint}</span>
      </Step>
      <Step art={<IosAdd />}>{t.ios.add}</Step>
      <Step art={<IosDone />}>{t.ios.confirm}</Step>
    </PlatformSection>
  );

  const android = (
    <PlatformSection
      key="android"
      id="android"
      title={t.android.title}
      browser={t.android.browser}
      mine={platform === "android"}
      mineLabel={t.yourDevice}
      stepsLabel={t.steps}
      before={platform === "android" ? quick : null}
    >
      <Step art={<AndroidMenu />}>{t.android.menu}</Step>
      <Step art={<AndroidAdd />}>{t.android.add}</Step>
      <Step art={<AndroidDone />}>{t.android.confirm}</Step>
    </PlatformSection>
  );

  return (
    <div className={styles.guide}>
      {standalone && (
        <p className="sg-note" role="status">
          {t.standalone}
        </p>
      )}
      {platform !== "android" && quick}
      {platform === "android" ? [android, ios] : [ios, android]}
      {platform === "other" && <p className={styles.desktop}>{t.desktop}</p>}
    </div>
  );
}

function PlatformSection({
  id,
  title,
  browser,
  mine,
  mineLabel,
  stepsLabel,
  before,
  children,
}: {
  id: string;
  title: string;
  browser: string;
  mine: boolean;
  mineLabel: string;
  stepsLabel: string;
  before?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.platform} data-mine={mine ? "" : undefined} aria-labelledby={`${id}-title`}>
      <div className={styles.platformHead}>
        <h2 id={`${id}-title`} className={styles.platformTitle}>
          {title}
        </h2>
        <span className={styles.browser}>{browser}</span>
        {mine && <span className="sg-chip sg-chip--accent">{mineLabel}</span>}
      </div>
      {before}
      <ol className={styles.steps} aria-label={`${title}: ${stepsLabel}`}>
        {children}
      </ol>
    </section>
  );
}

function Step({ art, children }: { art: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className={styles.step}>
      {art}
      <p className={styles.stepText}>{children}</p>
    </li>
  );
}
