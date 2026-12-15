import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Layers, RotateCw, Send, Shuffle, Sparkles } from "lucide-react";
import { KIND_META, QUESTION_CARDS, type PackKind } from "@/data/sassyData";
import { useMotionPreference } from "./BrandMark";
import { CardBackArt, DeckStack } from "./CardBacks";
import { ShuffleDeckVisual } from "./MotionPrimitives";
import { SassyCard } from "./SassyCard";

const ALL_KINDS: PackKind[] = [
  "questions",
  "this-or-that",
  "guess",
  "challenge",
  "surprise",
  "game-room",
];

const SAMPLE_FACES: Record<PackKind, { text: string; ruText: string; subtitle?: string }> = {
  questions: {
    text: "Which moment of ours has stayed with you the most?",
    ruText: "Какой наш общий момент остался в твоей памяти ярче всего и до сих пор согревает тебя?",
  },
  "this-or-that": {
    subtitle: "Pick in secret",
    text: "A kiss: Slow or Sudden?",
    ruText: "Поцелуй: медленный и неспешный или внезапный, без предупреждения?",
  },
  guess: {
    subtitle: "Answer lies face down",
    text: "Do I prefer surprises or plans?",
    ruText: "Что мне ближе: неожиданные сюрпризы поздно вечером или заранее продуманный план?",
  },
  challenge: {
    subtitle: "2 minutes · Take turns",
    text: "Give your partner a two-minute shoulder massage.",
    ruText: "Сделай партнёру неспешный двухминутный массаж плеч, не произнося ни слова.",
  },
  surprise: {
    subtitle: "Special task card",
    text: "Turn off the lights and talk only in whispers for five minutes.",
    ruText: "Выключите свет в комнате и следующие пять минут разговаривайте друг с другом только шёпотом.",
  },
  "game-room": {
    subtitle: "Act 2 of 4 · Strangers at the Bar",
    text: "Share three intriguing details about your fictional self — one of them secretly true.",
    ruText: "Расскажи три интригующие детали о своём вымышленном образе — одна из них должна быть правдой.",
  },
};

const FIVE_LEVELS: Array<{ level: 1 | 2 | 3 | 4 | 5; text: string }> = [
  { level: 1, text: QUESTION_CARDS[0]!.text },
  { level: 2, text: QUESTION_CARDS[2]!.text },
  { level: 3, text: QUESTION_CARDS[3]!.text },
  { level: 4, text: QUESTION_CARDS[5]!.text },
  { level: 5, text: QUESTION_CARDS[7]!.text },
];

export function CardGalleryScreen({ onNavigate }: { onNavigate: (hash: string) => void }) {
  const { animationsEnabled } = useMotionPreference();
  const [activeKind, setActiveKind] = useState<PackKind>("questions");
  const [cardKey, setCardKey] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [shuffling, setShuffling] = useState(false);
  const [fanned, setFanned] = useState(false);
  const [throwDir, setThrowDir] = useState(1);
  const [showRussian, setShowRussian] = useState(false);

  const triggerDeal = () => {
    setShuffling(false);
    setFlipped(false);
    setThrowDir(1);
    setCardKey((k) => k + 1);
  };

  const triggerThrow = () => {
    setShuffling(false);
    setFlipped(false);
    setThrowDir(1);
    const idx = ALL_KINDS.indexOf(activeKind);
    setActiveKind(ALL_KINDS[(idx + 1) % ALL_KINDS.length]!);
    setCardKey((k) => k + 1);
  };

  const triggerShuffle = () => {
    setShuffling(true);
    setFlipped(false);
    window.setTimeout(() => {
      setShuffling(false);
      setCardKey((k) => k + 1);
    }, animationsEnabled ? 680 : 60);
  };

  const activeSample = SAMPLE_FACES[activeKind];

  return (
    <div className="min-h-full space-y-8 px-4 pt-4 pb-14">
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate("#/")}
          aria-label="Back to Home"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-secondary/75 text-foreground"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="text-center">
          <p className="font-display text-xs tracking-[0.22em] uppercase text-rose">
            Card Gallery
          </p>
          <h1 className="font-display text-base font-medium text-foreground">
            Lacquer & Light
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowRussian((r) => !r)}
          className="min-h-[44px] rounded-xl border border-border bg-secondary/80 px-3 text-xs font-medium text-foreground"
        >
          {showRussian ? "EN" : "RU"}
        </button>
      </header>

      <div className="border-y border-border/70 py-5">
        <p className="sassy-kicker text-rose">THE THIRD MATERIAL</p>
        <p className="mt-3 font-display text-[26px] leading-[1.28] tracking-[-0.02em] text-foreground">
          Black-cherry lacquer. Engraved geometry. A living crimson edge.
        </p>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          A soft-touch sculpted card with a razor-thin light that follows your finger — neither paper nor glass.
        </p>
      </div>

      {/* Interactive Motion Stage */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xs font-medium tracking-[0.2em] uppercase text-muted-foreground">
            Live Motion Stage
          </h2>
          <span className="text-xs text-rose">{KIND_META[activeKind].label}</span>
        </div>

        <div className="relative min-h-[396px]">
          {shuffling ? (
            <div className="flex h-[396px] flex-col items-center justify-center gap-4">
              <ShuffleDeckVisual kind={activeKind} shuffling />
              <p className="text-xs tracking-[0.16em] uppercase text-muted-foreground">
                Shuffling...
              </p>
            </div>
          ) : (
            <AnimatePresence mode="popLayout" custom={throwDir}>
              <motion.div
                key={`${activeKind}-${cardKey}`}
                initial={{
                  opacity: 0,
                  y: animationsEnabled ? 34 : 0,
                  x: animationsEnabled ? 60 : 0,
                  rotate: animationsEnabled ? 5 : 0,
                  scale: animationsEnabled ? 0.94 : 1,
                }}
                animate={{ opacity: 1, y: 0, x: 0, rotate: 0, scale: 1 }}
                exit={{
                  opacity: 0,
                  x: animationsEnabled ? -260 : 0,
                  rotate: animationsEnabled ? -14 : 0,
                  transition: { duration: animationsEnabled ? 0.24 : 0.01 },
                }}
                transition={
                  animationsEnabled
                    ? { type: "spring", stiffness: 250, damping: 22, mass: 0.85 }
                    : { duration: 0.01 }
                }
              >
                <SassyCard
                  kind={activeKind}
                  isSurpriseSpecial={activeKind === "surprise"}
                  subtitle={activeSample.subtitle}
                  text={showRussian ? activeSample.ruText : activeSample.text}
                  cardNumber={ALL_KINDS.indexOf(activeKind) + 1}
                  totalCards={6}
                  level={activeKind === "questions" ? 3 : undefined}
                  flipped={flipped}
                  draggable
                  onThrowNext={triggerThrow}
                  onThrowPrev={triggerDeal}
                />
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        {/* Movement controls: Deal, Turn over, Shuffle, Throw */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={triggerDeal}
            className="sassy-primary-button min-h-[48px] px-3 text-sm"
          >
            <Layers className="h-4 w-4" />
            Deal
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="sassy-secondary-button min-h-[48px] px-3 text-sm"
          >
            <RotateCw className="h-4 w-4" />
            Turn over
          </button>
          <button
            type="button"
            onClick={triggerShuffle}
            className="sassy-secondary-button min-h-[48px] px-3 text-sm"
          >
            <Shuffle className="h-4 w-4" />
            Shuffle
          </button>
          <button
            type="button"
            onClick={triggerThrow}
            className="sassy-secondary-button min-h-[48px] px-3 text-sm"
          >
            <Send className="h-4 w-4" />
            Throw
          </button>
        </div>
      </section>

      {/* Deck Fan demo */}
      <section className="space-y-4 border-t border-border/60 pt-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xs font-medium tracking-[0.2em] uppercase text-muted-foreground">
            Deck Fan
          </h2>
          <button
            type="button"
            onClick={() => setFanned((f) => !f)}
            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-secondary/80 px-3 text-xs font-medium text-foreground"
          >
            <Sparkles className="h-3.5 w-3.5 text-rose" />
            {fanned ? "Close deck" : "Fan open"}
          </button>
        </div>
        <div className="py-4">
          <DeckStack
            kind={activeKind}
            fanned={fanned}
            size="lg"
            onClick={() => setFanned((f) => !f)}
            ariaLabel="Toggle fanned deck"
          />
        </div>
      </section>

      {/* All 6 Card Backs */}
      <section className="space-y-3 border-t border-border/60 pt-6">
        <h2 className="font-display text-xs font-medium tracking-[0.2em] uppercase text-muted-foreground">
          All Six Card Backs
        </h2>
        <div className="grid grid-cols-2 gap-3.5">
          {ALL_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => {
                setActiveKind(kind);
                setFlipped(true);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="flex flex-col items-center gap-2 text-left"
            >
              <div className="h-[220px] w-full">
                <CardBackArt kind={kind} />
              </div>
              <span className="text-xs font-medium text-foreground">{KIND_META[kind].label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* One Face of Each Kind */}
      <section className="space-y-4 border-t border-border/60 pt-6">
        <h2 className="font-display text-xs font-medium tracking-[0.2em] uppercase text-muted-foreground">
          One Face of Each Kind {showRussian ? "(Russian)" : "(English)"}
        </h2>
        <div className="space-y-4">
          {ALL_KINDS.map((kind, i) => (
            <SassyCard
              key={kind}
              kind={kind}
              isSurpriseSpecial={kind === "surprise"}
              subtitle={SAMPLE_FACES[kind].subtitle}
              text={showRussian ? SAMPLE_FACES[kind].ruText : SAMPLE_FACES[kind].text}
              cardNumber={i + 1}
              totalCards={6}
              level={kind === "questions" ? 3 : undefined}
              heightClass="min-h-[260px]"
              breathe={false}
            />
          ))}
        </div>
      </section>

      {/* All 5 Levels of a Question Card */}
      <section className="space-y-4 border-t border-border/60 pt-6">
        <h2 className="font-display text-xs font-medium tracking-[0.2em] uppercase text-muted-foreground">
          Five Levels of a Question Card
        </h2>
        <div className="space-y-4">
          {FIVE_LEVELS.map((item) => (
            <SassyCard
              key={item.level}
              kind="questions"
              text={item.text}
              cardNumber={item.level}
              totalCards={5}
              level={item.level}
              heightClass="min-h-[250px]"
              breathe={false}
            />
          ))}
        </div>
      </section>
    </div>
  );
}