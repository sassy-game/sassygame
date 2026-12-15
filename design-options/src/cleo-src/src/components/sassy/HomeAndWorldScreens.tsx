import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  Compass,
  Heart,
  Home,
  Layers,
  Play,
  ShoppingBag,
  User,
} from "lucide-react";
import {
  JOURNAL_ARTICLES,
  PACKS,
  UI_COPY,
  type Language,
  type PackMeta,
} from "@/data/sassyData";
import { SassyLogo } from "./BrandMark";
import { DeckStack } from "./CardBacks";
import { SassyCard } from "./SassyCard";

export function AgeGateScreen({
  language,
  onSelectLanguage,
  onConfirm,
}: {
  language: Language;
  onSelectLanguage: (lang: Language) => void;
  onConfirm: () => void;
}) {
  const [leftNotice, setLeftNotice] = useState(false);
  const copy = UI_COPY[language];

  if (leftNotice) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center px-7 py-12 text-center">
        <SassyLogo stacked size="lg" />
        <p className="mt-10 font-display text-3xl leading-tight text-foreground">
          See you when you are ready.
        </p>
        <p className="mt-4 max-w-[280px] text-sm leading-relaxed text-muted-foreground">
          SASSYGAME is created for adults aged 18 and over.
        </p>
        <button
          type="button"
          onClick={() => setLeftNotice(false)}
          className="sassy-secondary-button mt-9 w-full px-6 text-sm"
        >
          Return to age check
        </button>
      </div>
    );
  }

  return (
    <div className="sassy-grain relative flex min-h-full flex-col overflow-hidden px-5 pt-6 pb-7">
      <div
        aria-hidden="true"
        className="sassy-light-drift pointer-events-none absolute -top-28 left-1/2 h-[430px] w-[430px] -translate-x-1/2 rounded-full bg-primary/25 blur-[90px]"
      />

      <div className="relative z-10 flex items-center justify-between">
        <SassyLogo size="sm" />
        <div
          role="group"
          aria-label="Language"
          className="inline-flex rounded-full border border-border bg-background/45 p-1 backdrop-blur-md"
        >
          {(["ET", "EN", "RU"] as Language[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => onSelectLanguage(lang)}
              aria-pressed={language === lang}
              className={`min-h-[44px] min-w-[46px] rounded-full px-2.5 text-xs font-medium tracking-[0.12em] transition-colors ${
                language === lang
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      <div className="relative z-10 my-auto flex flex-col items-center pb-5 pt-10 text-center">
        <div className="relative mb-9 flex h-[300px] w-full items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute h-56 w-56 rounded-full border border-primary/25"
          />
          <div
            aria-hidden="true"
            className="absolute h-72 w-72 rounded-full border border-primary/10"
          />
          <div className="sassy-breathe-slow rotate-[-7deg]">
            <DeckStack kind="questions" size="lg" />
          </div>
          <span className="sassy-kicker absolute bottom-1 right-1 text-rose">18+ · FOR TWO</span>
        </div>
        <h1 className="font-display text-[42px] leading-[1.12] tracking-[-0.035em] text-foreground">
          For two.
          <br />
          After hours.
        </h1>
        <p className="mt-5 max-w-[300px] text-sm leading-relaxed text-muted-foreground">
          {copy.ageSubtitle}
        </p>
      </div>

      <div className="relative z-10 space-y-2.5">
        <button
          type="button"
          onClick={onConfirm}
          className="sassy-primary-button w-full px-6 text-base"
        >
          {copy.ageConfirm}
          <ArrowUpRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => setLeftNotice(true)}
          className="min-h-[48px] w-full px-6 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {copy.ageLeave}
        </button>
      </div>
    </div>
  );
}

export function HomeScreen({
  language,
  onNavigate,
}: {
  language: Language;
  onNavigate: (hash: string) => void;
}) {
  const copy = UI_COPY[language];
  const leadArticle = JOURNAL_ARTICLES[0]!;

  return (
    <div className="sassy-grain relative px-5 pb-32 pt-5">
      <header className="relative z-20 flex items-center justify-between">
        <SassyLogo size="md" />
        <button
          type="button"
          onClick={() => onNavigate("#/cards")}
          className="sassy-secondary-button min-h-[44px] px-4 text-xs"
        >
          <Layers className="h-4 w-4 text-rose" />
          Card gallery
        </button>
      </header>

      <section className="relative pt-10">
        <div
          aria-hidden="true"
          className="sassy-light-drift pointer-events-none absolute -right-40 top-0 h-[420px] w-[420px] rounded-full bg-primary/25 blur-[90px]"
        />
        <div className="relative z-10">
          <p className="sassy-kicker text-rose">A PRIVATE GAME FOR TWO</p>
          <h1 className="mt-4 max-w-[350px] font-display text-[47px] leading-[1.09] tracking-[-0.045em] text-foreground">
            Get closer,
            <br />
            one card
            <br />
            at a time.
          </h1>
          <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
            One phone. Two people. Nothing else in the room.
          </p>
        </div>

        <div className="relative mt-5 h-[292px]">
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 h-60 w-60 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/20"
          />
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary/10"
          />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rotate-[-5deg]">
            <DeckStack
              kind="questions"
              size="lg"
              fanned
              onClick={() => onNavigate("#/pack/after-dark")}
              ariaLabel="Open the After Dark deck"
            />
          </div>
          <div className="absolute bottom-5 left-0 border-l border-primary/60 pl-3">
            <p className="sassy-kicker text-foreground">AFTER DARK</p>
            <p className="mt-1 text-xs text-muted-foreground">8 cards · 30–60 min</p>
          </div>
          <span className="absolute bottom-5 right-0 font-display text-3xl text-rose">03</span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("#/pack/after-dark")}
          className="sassy-primary-button relative z-10 w-full px-6 text-base"
        >
          Open After Dark
          <ArrowUpRight className="h-4 w-4" />
        </button>
      </section>

      <section className="mt-12">
        <div className="mb-4 flex items-end justify-between">
          <div>
            <p className="sassy-kicker text-muted-foreground">{copy.continuePlaying}</p>
            <h2 className="mt-2 font-display text-2xl text-foreground">Your evening, unfinished.</h2>
          </div>
          <span className="text-xs tabular-nums text-rose">02</span>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("#/play/questions?card=4")}
          className="sassy-plaque group relative w-full overflow-hidden rounded-[26px] border border-primary/35 p-5 text-left"
        >
          <div className="flex items-center gap-5">
            <div className="shrink-0 -rotate-6 transition-transform duration-300 group-hover:rotate-0">
              <DeckStack kind="questions" size="sm" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="sassy-kicker text-rose">QUESTIONS</p>
              <h3 className="mt-2 font-display text-2xl text-foreground">First Spark</h3>
              <p className="mt-1 text-xs text-muted-foreground">Card 4 of 8 · Warm</p>
            </div>
            <ArrowUpRight className="h-5 w-5 shrink-0 text-rose" />
          </div>
          <div className="mt-5 h-1 overflow-hidden rounded-full bg-foreground/10">
            <div className="h-full w-1/2 rounded-full bg-primary" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("#/gameroom/strangers-at-the-bar?step=2")}
          className="group mt-3 flex min-h-[86px] w-full items-center gap-4 rounded-[24px] border border-lavender/25 bg-secondary/35 p-4 text-left transition-colors hover:bg-secondary/60"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-lavender/35 bg-lavender/10 text-lavender">
            <Play className="h-4 w-4 fill-current" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="sassy-kicker block text-lavender">GAME ROOM</span>
            <span className="mt-1 block text-sm font-medium text-foreground">Strangers at the Bar</span>
            <span className="mt-1 block text-xs text-muted-foreground">Step 2 of 4</span>
          </span>
          <ChevronRight className="h-5 w-5 text-muted-foreground transition-transform group-hover:translate-x-1" />
        </button>
      </section>

      <section className="mt-12">
        <p className="sassy-kicker text-muted-foreground">{copy.worldsTitle}</p>
        <div className="mt-4 border-t border-border/70">
          <button
            type="button"
            onClick={() => onNavigate("#/pack/after-dark")}
            className="group grid min-h-[112px] w-full grid-cols-[44px_1fr_auto] items-center gap-3 border-b border-border/70 py-5 text-left"
          >
            <span className="font-display text-2xl text-primary">01</span>
            <span>
              <span className="block font-display text-[26px] tracking-[-0.02em] text-foreground">QUESTIONS</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">From first spark to late-night truth</span>
            </span>
            <ArrowUpRight className="h-5 w-5 text-primary transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate("#/world/games")}
            className="group grid min-h-[112px] w-full grid-cols-[44px_1fr_auto] items-center gap-3 border-b border-border/70 py-5 text-left"
          >
            <span className="font-display text-2xl text-rose">02</span>
            <span>
              <span className="block font-display text-[26px] tracking-[-0.02em] text-foreground">GAMES</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">Secret picks, guesses and little dares</span>
            </span>
            <ArrowUpRight className="h-5 w-5 text-rose transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate("#/gameroom/strangers-at-the-bar")}
            className="group grid min-h-[112px] w-full grid-cols-[44px_1fr_auto] items-center gap-3 border-b border-border/70 py-5 text-left"
          >
            <span className="font-display text-2xl text-lavender">03</span>
            <span>
              <span className="block font-display text-[26px] tracking-[-0.02em] text-foreground">GAME ROOM</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">A guided scene with a different you</span>
            </span>
            <ArrowUpRight className="h-5 w-5 text-lavender transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
          </button>
        </div>
      </section>

      <section className="mt-12 border-t border-border/70 pt-7">
        <div className="flex items-center justify-between">
          <p className="sassy-kicker text-rose">THE SASSY JOURNAL</p>
          <button
            type="button"
            onClick={() => onNavigate("#/journal")}
            className="min-h-[44px] px-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            All articles
          </button>
        </div>
        <button
          type="button"
          onClick={() => onNavigate(`#/journal/${leadArticle.slug}`)}
          className="group mt-3 w-full text-left"
        >
          <BookOpen className="h-5 w-5 text-rose" />
          <h2 className="mt-5 max-w-[330px] font-display text-[31px] leading-[1.2] tracking-[-0.025em] text-foreground">
            {leadArticle.title}
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{leadArticle.excerpt}</p>
          <span className="mt-5 flex items-center justify-between border-t border-border/60 pt-4 text-xs text-rose">
            {leadArticle.readTime}
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" />
          </span>
        </button>
      </section>
    </div>
  );
}

export function GamesWorldScreen({
  ownedIds,
  onNavigate,
}: {
  ownedIds: string[];
  onNavigate: (hash: string) => void;
}) {
  const gamePacks = PACKS.filter((p) => p.world === "GAMES");

  return (
    <div className="sassy-grain relative px-5 pb-32 pt-4">
      <header className="relative z-10 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate("#/")}
          aria-label="Back to Home"
          className="sassy-icon-button"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="sassy-kicker text-rose">WORLD 02</span>
        <div className="w-11" />
      </header>

      <div className="relative mt-9 border-b border-border/70 pb-7">
        <div aria-hidden="true" className="absolute -right-28 -top-20 h-64 w-64 rounded-full bg-primary/20 blur-[70px]" />
        <p className="sassy-kicker relative text-rose">PICK A MOOD</p>
        <h1 className="relative mt-3 font-display text-[52px] tracking-[-0.045em] text-foreground">GAMES</h1>
        <p className="relative mt-3 max-w-[300px] text-sm leading-relaxed text-muted-foreground">
          Four decks. One phone. Pass it between you and let the next card decide.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-9 pt-8">
        {gamePacks.map((pack, index) => {
          const isOwned = ownedIds.includes(pack.id);
          const statusText = pack.priceLabel === "Free" ? "Free" : isOwned ? "Yours" : pack.priceLabel;
          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => onNavigate(pack.playRoute)}
              className="group flex min-w-0 flex-col items-center text-center"
            >
              <div className="relative mb-5 flex h-[230px] w-full items-center justify-center">
                <span className="absolute left-0 top-0 font-display text-xl text-muted-foreground/60">0{index + 1}</span>
                <div className="scale-[0.82] transition-transform duration-500 group-hover:-translate-y-2 group-hover:rotate-2 group-hover:scale-[0.86]">
                  <DeckStack kind={pack.kind} size="lg" />
                </div>
              </div>
              <p className="min-h-[42px] font-display text-[19px] leading-snug text-foreground">{pack.title}</p>
              <p className="mt-2 rounded-full border border-border/70 px-3 py-1 text-xs font-medium text-rose">{statusText}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PackDetailScreen({
  owned,
  favourite,
  onToggleFavourite,
  onBuy,
  onNavigate,
}: {
  owned: boolean;
  favourite: boolean;
  onToggleFavourite: () => void;
  onBuy: (pack: PackMeta) => void;
  onNavigate: (hash: string) => void;
}) {
  const [fanned, setFanned] = useState(true);
  const pack = PACKS.find((p) => p.id === "after-dark")!;

  return (
    <div className="sassy-grain relative px-5 pb-14 pt-4">
      <header className="relative z-20 flex items-center justify-between">
        <button type="button" onClick={() => onNavigate("#/")} aria-label="Back" className="sassy-icon-button">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="sassy-kicker text-rose">QUESTIONS · 01</span>
        <button
          type="button"
          onClick={onToggleFavourite}
          aria-label={favourite ? "Remove from favourites" : "Add to favourites"}
          className="sassy-icon-button"
        >
          <Heart className={`h-5 w-5 ${favourite ? "fill-primary text-primary" : ""}`} />
        </button>
      </header>

      <section className="relative pt-8 text-center">
        <div aria-hidden="true" className="sassy-light-drift pointer-events-none absolute left-1/2 top-0 h-80 w-80 -translate-x-1/2 rounded-full bg-primary/30 blur-[80px]" />
        <p className="sassy-kicker relative text-rose">FOR THE LATE HOURS</p>
        <h1 className="relative mt-3 font-display text-[50px] tracking-[-0.045em] text-foreground">{pack.title}</h1>
        <p className="relative mt-2 text-sm text-muted-foreground">{pack.tagline}</p>

        <div className="relative mx-auto mt-3 flex h-[330px] items-center justify-center">
          <div aria-hidden="true" className="absolute h-64 w-64 rounded-full border border-primary/20" />
          <div aria-hidden="true" className="absolute h-80 w-80 rounded-full border border-primary/10" />
          <DeckStack
            kind="questions"
            size="lg"
            fanned={fanned}
            onClick={() => setFanned((f) => !f)}
            ariaLabel="Tap to fan or close the After Dark deck"
          />
        </div>
        <button
          type="button"
          onClick={() => setFanned((f) => !f)}
          className="relative min-h-[44px] px-4 text-xs font-medium tracking-[0.12em] text-muted-foreground hover:text-foreground"
        >
          {fanned ? "GATHER THE DECK" : "FAN THE DECK"}
        </button>
      </section>

      <section className="mt-5 grid grid-cols-2 gap-3 border-y border-border/70 py-5 text-left">
        <div>
          <p className="sassy-kicker text-muted-foreground">INTENSITY</p>
          <div className="mt-3 flex items-center gap-1.5" aria-label="Intensity 3 of 5, Bold">
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n} className={`block h-1.5 rounded-full ${n <= 3 ? "w-5 bg-primary" : "w-2 bg-foreground/15"}`} />
            ))}
          </div>
          <p className="mt-2 text-xs font-medium text-foreground">3 of 5 · Bold</p>
        </div>
        <div className="border-l border-border/70 pl-4">
          <p className="sassy-kicker text-muted-foreground">THE EVENING</p>
          <p className="mt-3 text-sm text-foreground">{pack.duration}</p>
          <p className="mt-1 text-xs text-muted-foreground">{pack.cardCount} cards</p>
        </div>
      </section>

      <div className="mt-7">
        <SassyCard
          kind="questions"
          text="Which moment of ours has stayed with you the most?"
          cardNumber={4}
          totalCards={8}
          level={3}
          heightClass="min-h-[250px]"
          breathe={false}
        />
      </div>

      <div className="mt-6 space-y-2.5">
        {owned ? (
          <button type="button" onClick={() => onNavigate("#/play/questions")} className="sassy-primary-button w-full px-5 text-base">
            Play After Dark
            <ArrowUpRight className="h-4 w-4" />
          </button>
        ) : (
          <button type="button" onClick={() => onBuy(pack)} className="sassy-primary-button w-full px-5 text-base">
            Buy for €6.90
            <ArrowUpRight className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => onNavigate("#/play/questions?preview=2")}
          className="sassy-secondary-button w-full px-5 text-sm"
        >
          Try 2 cards for free
        </button>
      </div>
    </div>
  );
}

export function BottomTabBar({
  currentPath,
  language,
  onNavigate,
}: {
  currentPath: string;
  language: Language;
  onNavigate: (hash: string) => void;
}) {
  const copy = UI_COPY[language];
  const tabs = [
    { path: "/", hash: "#/", label: copy.tabHome, icon: Home },
    { path: "/store", hash: "#/store", label: copy.tabStore, icon: ShoppingBag },
    { path: "/my-games", hash: "#/my-games", label: copy.tabMyGames, icon: Compass },
    { path: "/account", hash: "#/account", label: copy.tabAccount, icon: User },
  ];

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-3 left-1/2 z-30 w-[calc(100%_-_24px)] max-w-[366px] -translate-x-1/2 rounded-[25px] border border-border/80 bg-obsidian-raised/90 p-1.5 shadow-2xl backdrop-blur-xl"
    >
      <div className="grid grid-cols-4 gap-1">
        {tabs.map((tab) => {
          const active = currentPath === tab.path;
          const Icon = tab.icon;
          return (
            <button
              key={tab.path}
              type="button"
              onClick={() => onNavigate(tab.hash)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-[19px] px-1 text-xs font-medium transition-colors ${
                active ? "bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className={`h-5 w-5 ${active ? "text-rose" : ""}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
