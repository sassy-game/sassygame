import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCw, Shuffle } from "lucide-react";
import {
  CHALLENGE_CARDS,
  GUESS_CARDS,
  QUESTION_CARDS,
  SURPRISE_CARDS,
  THIS_OR_THAT_ROUNDS,
  type Language,
} from "@/data/sassyData";
import { useMotionPreference } from "./BrandMark";
import { RevealPairCards, ShuffleDeckVisual } from "./MotionPrimitives";
import { SassyCard } from "./SassyCard";

function PlayerHeader({
  title,
  progressLabel,
  onBack,
}: {
  title: string;
  progressLabel: string;
  onBack: () => void;
}) {
  return (
    <header className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="sassy-icon-button"
      >
        <ArrowLeft className="h-5 w-5" />
      </button>
      <div className="text-center">
        <p className="font-display text-xs tracking-[0.2em] uppercase text-muted-foreground">
          {title}
        </p>
        <p className="text-xs font-medium text-foreground">{progressLabel}</p>
      </div>
      <div className="w-11" />
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* 1. QUESTIONS PLAYER (light to deep, levels 1–5, drag + buttons)     */
/* ------------------------------------------------------------------ */
export function QuestionsPlayer({
  startCard = 1,
  previewLimit,
  language,
  onNavigate,
  onBuyAfterDark,
}: {
  startCard?: number;
  previewLimit?: number | undefined;
  language: Language;
  onNavigate: (hash: string) => void;
  onBuyAfterDark?: () => void;
}) {
  const { animationsEnabled } = useMotionPreference();
  const deck = previewLimit ? QUESTION_CARDS.slice(0, previewLimit) : QUESTION_CARDS;
  const safeStart = Math.max(0, Math.min(deck.length - 1, startCard - 1));
  const [index, setIndex] = useState(safeStart);
  const [direction, setDirection] = useState(1);
  const [flipped, setFlipped] = useState(false);
  const [shuffling, setShuffling] = useState(false);

  const card = deck[index] ?? deck[0]!;
  const isEndOfPreview = Boolean(previewLimit && index === deck.length - 1);

  const goNext = () => {
    if (index >= deck.length - 1) return;
    setFlipped(false);
    setDirection(1);
    setIndex((i) => Math.min(deck.length - 1, i + 1));
  };

  const goPrev = () => {
    if (index <= 0) return;
    setFlipped(false);
    setDirection(-1);
    setIndex((i) => Math.max(0, i - 1));
  };

  const restartDeck = () => {
    setShuffling(true);
    setFlipped(false);
    window.setTimeout(() => {
      setDirection(1);
      setIndex(0);
      setShuffling(false);
    }, animationsEnabled ? 640 : 40);
  };

  const cardVariants = {
    enter: (dir: number) => ({
      x: animationsEnabled ? (dir > 0 ? 110 : -110) : 0,
      y: animationsEnabled ? 24 : 0,
      rotate: animationsEnabled ? (dir > 0 ? 6 : -6) : 0,
      opacity: 0,
      scale: animationsEnabled ? 0.94 : 1,
    }),
    center: {
      x: 0,
      y: 0,
      rotate: 0,
      opacity: 1,
      scale: 1,
      transition: animationsEnabled
        ? { type: "spring" as const, stiffness: 260, damping: 23, mass: 0.85 }
        : { duration: 0.01 },
    },
    exit: (dir: number) => ({
      x: animationsEnabled ? (dir > 0 ? -260 : 260) : 0,
      rotate: animationsEnabled ? (dir > 0 ? -14 : 14) : 0,
      opacity: 0,
      transition: animationsEnabled ? { duration: 0.24, ease: [0.4, 0, 1, 1] as const } : { duration: 0.01 },
    }),
  };

  const displayText = language === "RU" && card.ruText ? card.ruText : card.text;

  return (
    <div className="flex min-h-full flex-col pb-8">
      <PlayerHeader
        title={previewLimit ? "After Dark · Free Preview" : "First Spark"}
        progressLabel={`Card ${index + 1} of ${deck.length}`}
        onBack={() => onNavigate(previewLimit ? "#/pack/after-dark" : "#/")}
      />

      {/* Subtle progress bar */}
      <div className="mx-5 mb-4 h-1 overflow-hidden rounded-full bg-secondary">
        <div
          className="h-full rounded-full bg-primary transition-all duration-400"
          style={{ width: `${((index + 1) / deck.length) * 100}%` }}
        />
      </div>

      <div className="relative flex flex-1 flex-col justify-center px-4">
        {shuffling ? (
          <div className="flex flex-col items-center gap-4 py-10">
            <ShuffleDeckVisual kind="questions" shuffling />
            <p className="text-sm text-muted-foreground">Shuffling the deck...</p>
          </div>
        ) : (
          <AnimatePresence mode="popLayout" custom={direction}>
            <motion.div
              key={card.id}
              custom={direction}
              variants={cardVariants}
              initial="enter"
              animate="center"
              exit="exit"
            >
              <SassyCard
                kind="questions"
                text={displayText}
                cardNumber={index + 1}
                totalCards={deck.length}
                level={card.level}
                flipped={flipped}
                draggable
                onThrowNext={goNext}
                onThrowPrev={goPrev}
              />
            </motion.div>
          </AnimatePresence>
        )}
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Drag left for next · Drag right for previous
        </p>
      </div>

      {/* Accessible controls matching every gesture */}
      <div className="mt-5 flex flex-col gap-3 px-4">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={index === 0}
            className="sassy-secondary-button min-h-[48px] px-3 text-sm disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Back
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            className="sassy-secondary-button min-h-[48px] whitespace-nowrap px-2 text-xs"
          >
            <RotateCw className="h-4 w-4" />
            Turn over
          </button>
          {index < deck.length - 1 ? (
            <button
              type="button"
              onClick={goNext}
              className="sassy-primary-button min-h-[48px] px-3 text-sm"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : isEndOfPreview && onBuyAfterDark ? (
            <button
              type="button"
              onClick={onBuyAfterDark}
              className="sassy-primary-button min-h-[48px] px-3 text-sm"
            >
              Unlock
            </button>
          ) : (
            <button
              type="button"
              onClick={restartDeck}
              className="sassy-primary-button min-h-[48px] px-3 text-sm"
            >
              <Shuffle className="h-4 w-4" />
              Again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. THIS OR THAT PLAYER (secret pick -> hand-off -> reveal + task)   */
/* ------------------------------------------------------------------ */
type TotPhase = "p1" | "handoff" | "p2" | "suspense" | "reveal" | "surprise";

export function ThisOrThatPlayer({ onNavigate }: { onNavigate: (hash: string) => void }) {
  const { animationsEnabled } = useMotionPreference();
  const [roundIdx, setRoundIdx] = useState(0);
  const [phase, setPhase] = useState<TotPhase>("p1");
  const [pick1, setPick1] = useState<string>("");
  const [pick2, setPick2] = useState<string>("");
  const [surpriseFlipped, setSurpriseFlipped] = useState(false);

  const round = THIS_OR_THAT_ROUNDS[roundIdx] ?? THIS_OR_THAT_ROUNDS[0]!;

  useEffect(() => {
    if (phase !== "suspense") return;
    const waitMs = animationsEnabled ? 680 : 60;
    const timer = window.setTimeout(() => setPhase("reveal"), waitMs);
    return () => window.clearTimeout(timer);
  }, [phase, animationsEnabled]);

  const chooseP1 = (choice: string) => {
    setPick1(choice);
    setPhase("handoff");
  };

  const chooseP2 = (choice: string) => {
    setPick2(choice);
    setPhase("suspense");
  };

  const advanceAfterReveal = () => {
    if (round.surpriseAfter) {
      setSurpriseFlipped(false);
      setPhase("surprise");
    } else {
      nextRound();
    }
  };

  const nextRound = () => {
    const next = (roundIdx + 1) % THIS_OR_THAT_ROUNDS.length;
    setRoundIdx(next);
    setPick1("");
    setPick2("");
    setPhase("p1");
  };

  return (
    <div className="flex min-h-full flex-col pb-8">
      <PlayerHeader
        title="This or That: Date Night"
        progressLabel={`Round ${roundIdx + 1} of ${THIS_OR_THAT_ROUNDS.length}`}
        onBack={() => onNavigate("#/world/games")}
      />

      <div className="flex flex-1 flex-col justify-center px-4">
        {phase === "p1" && (
          <SassyCard
            kind="this-or-that"
            subtitle="Player 1 · Pick in secret"
            text={round.prompt}
            cardNumber={round.number}
            totalCards={THIS_OR_THAT_ROUNDS.length}
            footer={
              <div className="grid grid-cols-1 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => chooseP1(round.optionA)}
                  className="min-h-[52px] w-full rounded-xl border border-rose/45 bg-secondary/90 px-4 text-base font-medium text-foreground transition-colors hover:border-rose hover:bg-accent"
                >
                  {round.optionA}
                </button>
                <button
                  type="button"
                  onClick={() => chooseP1(round.optionB)}
                  className="min-h-[52px] w-full rounded-xl border border-rose/45 bg-secondary/90 px-4 text-base font-medium text-foreground transition-colors hover:border-rose hover:bg-accent"
                >
                  {round.optionB}
                </button>
              </div>
            }
          />
        )}

        {phase === "handoff" && (
          <div className="sassy-plaque flex min-h-[396px] flex-col items-center justify-between rounded-[24px] border border-rose/40 p-6 text-center">
            <span className="font-display text-xs tracking-[0.22em] uppercase text-rose">
              Pass the phone
            </span>
            <div className="space-y-3 py-8">
              <p className="font-display text-2xl font-normal text-foreground">
                Player 1 has locked their card.
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Hand the phone to Player 2. Nothing from the first pick is shown here.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPhase("p2")}
              className="sassy-primary-button w-full px-5 text-base"
            >
              I am Player 2 — Ready
            </button>
          </div>
        )}

        {phase === "p2" && (
          <SassyCard
            kind="this-or-that"
            subtitle="Player 2 · Pick in secret"
            text={round.prompt}
            cardNumber={round.number}
            totalCards={THIS_OR_THAT_ROUNDS.length}
            footer={
              <div className="grid grid-cols-1 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => chooseP2(round.optionA)}
                  className="min-h-[52px] w-full rounded-xl border border-rose/45 bg-secondary/90 px-4 text-base font-medium text-foreground transition-colors hover:border-rose hover:bg-accent"
                >
                  {round.optionA}
                </button>
                <button
                  type="button"
                  onClick={() => chooseP2(round.optionB)}
                  className="min-h-[52px] w-full rounded-xl border border-rose/45 bg-secondary/90 px-4 text-base font-medium text-foreground transition-colors hover:border-rose hover:bg-accent"
                >
                  {round.optionB}
                </button>
              </div>
            }
          />
        )}

        {(phase === "suspense" || phase === "reveal") && (
          <div className="space-y-6">
            <RevealPairCards
              revealed={phase === "reveal"}
              pick1={pick1}
              pick2={pick2}
              prompt={round.prompt}
            />
            {phase === "suspense" ? (
              <p className="text-center text-sm text-muted-foreground">
                Holding breath... turning both cards over
              </p>
            ) : (
              <div className="space-y-3 text-center">
                <p className="font-display text-lg text-foreground">
                  {pick1 === pick2
                    ? "You are on the exact same wavelength."
                    : "Two different instincts — talk about why."}
                </p>
                <button
                  type="button"
                  onClick={advanceAfterReveal}
                  className="sassy-primary-button w-full px-5 text-base"
                >
                  {round.surpriseAfter ? "Draw next card" : "Next round"}
                </button>
              </div>
            )}
          </div>
        )}

        {phase === "surprise" && round.surpriseAfter && (
          <div className="space-y-4">
            <SassyCard
              kind="surprise"
              isSurpriseSpecial
              subtitle="Between choices · Special card"
              text={round.surpriseAfter.text}
              cardNumber={round.number}
              totalCards={THIS_OR_THAT_ROUNDS.length}
              flipped={surpriseFlipped}
              onFlip={() => setSurpriseFlipped((f) => !f)}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSurpriseFlipped((f) => !f)}
                className="min-h-[48px] rounded-xl border border-border bg-secondary/80 text-sm font-medium text-foreground"
              >
                Turn over
              </button>
              <button
                type="button"
                onClick={nextRound}
                className="min-h-[48px] rounded-xl bg-primary text-sm font-medium text-primary-foreground"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. GUESS PLAYER (answer face down until revealed + live score)      */
/* ------------------------------------------------------------------ */
export function GuessPlayer({ onNavigate }: { onNavigate: (hash: string) => void }) {
  const [index, setIndex] = useState(0);
  const [selectedGuess, setSelectedGuess] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [score, setScore] = useState(0);
  const [scoredThisRound, setScoredThisRound] = useState(false);

  const card = GUESS_CARDS[index] ?? GUESS_CARDS[0]!;

  const handleReveal = () => {
    setRevealed(true);
  };

  const recordOutcome = (correct: boolean) => {
    if (!scoredThisRound && correct) setScore((s) => s + 1);
    setScoredThisRound(true);
    const next = (index + 1) % GUESS_CARDS.length;
    setIndex(next);
    setSelectedGuess(null);
    setRevealed(false);
    setScoredThisRound(false);
  };

  return (
    <div className="flex min-h-full flex-col pb-8">
      <PlayerHeader
        title="How Well Do You Know Me?"
        progressLabel={`Score: ${score} · Card ${index + 1} of ${GUESS_CARDS.length}`}
        onBack={() => onNavigate("#/world/games")}
      />

      <div className="flex flex-1 flex-col justify-center gap-4 px-4">
        <SassyCard
          kind="guess"
          subtitle={revealed ? `Truth: ${card.secretAnswer}` : card.hint}
          text={revealed ? card.revealNote : card.question}
          cardNumber={index + 1}
          totalCards={GUESS_CARDS.length}
          flipped={!revealed && selectedGuess !== null}
          onFlip={selectedGuess ? () => setRevealed((r) => !r) : undefined}
          footer={
            !revealed && selectedGuess === null ? (
              <div className="grid grid-cols-2 gap-2.5 pt-2">
                {card.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSelectedGuess(opt)}
                    className="min-h-[48px] rounded-xl border border-rose/40 bg-secondary/85 px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            ) : undefined
          }
        />

        {selectedGuess && !revealed && (
          <div className="space-y-3 text-center">
            <p className="text-sm text-muted-foreground">
              Your guess: <strong className="text-foreground">{selectedGuess}</strong>. The answer
              lies face down.
            </p>
            <button
              type="button"
              onClick={handleReveal}
              className="sassy-primary-button w-full px-5 text-base"
            >
              Turn over to reveal
            </button>
          </div>
        )}

        {revealed && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => recordOutcome(false)}
              className="min-h-[52px] rounded-xl border border-border bg-secondary/85 px-4 text-sm font-medium text-foreground"
            >
              Missed (+0)
            </button>
            <button
              type="button"
              onClick={() => recordOutcome(true)}
              className="min-h-[52px] rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              Got it (+1)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. CHALLENGE PLAYER (taking turns, Skip always as large as Done)    */
/* ------------------------------------------------------------------ */
export function ChallengePlayer({ onNavigate }: { onNavigate: (hash: string) => void }) {
  const [index, setIndex] = useState(0);
  const [playerTurn, setPlayerTurn] = useState<1 | 2>(1);
  const [flipped, setFlipped] = useState(false);

  const card = CHALLENGE_CARDS[index] ?? CHALLENGE_CARDS[0]!;

  const nextTurn = () => {
    setFlipped(false);
    setIndex((i) => (i + 1) % CHALLENGE_CARDS.length);
    setPlayerTurn((p) => (p === 1 ? 2 : 1));
  };

  return (
    <div className="flex min-h-full flex-col pb-8">
      <PlayerHeader
        title="Dare a Little"
        progressLabel={`Player ${playerTurn}'s turn · Card ${index + 1} of ${CHALLENGE_CARDS.length}`}
        onBack={() => onNavigate("#/world/games")}
      />

      <div className="flex flex-1 flex-col justify-center gap-4 px-4">
        <SassyCard
          kind="challenge"
          subtitle={`Player ${playerTurn} · ${card.durationNote}`}
          text={card.text}
          cardNumber={index + 1}
          totalCards={CHALLENGE_CARDS.length}
          flipped={flipped}
          draggable
          onThrowNext={nextTurn}
        />

        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="mx-auto flex min-h-[44px] items-center gap-1.5 px-4 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <RotateCw className="h-3.5 w-3.5" />
          Turn over
        </button>

        {/* Skip is ALWAYS shown and is the exact same size as Done */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={nextTurn}
            className="sassy-secondary-button min-h-[54px] w-full px-4 text-base"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={nextTurn}
            className="sassy-primary-button w-full px-4 text-base"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. SURPRISE DRAW PLAYER (shuffle animation -> random card drawn)    */
/* ------------------------------------------------------------------ */
export function SurpriseDrawPlayer({ onNavigate }: { onNavigate: (hash: string) => void }) {
  const { animationsEnabled } = useMotionPreference();
  const [shuffling, setShuffling] = useState(true);
  const [cardIdx, setCardIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setShuffling(false), animationsEnabled ? 720 : 60);
    return () => window.clearTimeout(t);
  }, [animationsEnabled]);

  const shuffleAndDraw = () => {
    setShuffling(true);
    setFlipped(false);
    window.setTimeout(() => {
      setCardIdx((prev) => {
        const candidates = SURPRISE_CARDS.map((_, i) => i).filter((i) => i !== prev);
        const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? 0;
        return pick;
      });
      setShuffling(false);
    }, animationsEnabled ? 680 : 60);
  };

  const card = SURPRISE_CARDS[cardIdx] ?? SURPRISE_CARDS[0]!;

  return (
    <div className="flex min-h-full flex-col pb-8">
      <PlayerHeader
        title="Surprise Draw"
        progressLabel={`Card ${cardIdx + 1} of ${SURPRISE_CARDS.length}`}
        onBack={() => onNavigate("#/world/games")}
      />

      <div className="flex flex-1 flex-col justify-center gap-5 px-4">
        {shuffling ? (
          <div className="flex flex-col items-center gap-5 py-12">
            <ShuffleDeckVisual kind="surprise" shuffling />
            <p className="font-display text-sm tracking-[0.14em] uppercase text-rose">
              Shuffling the deck...
            </p>
          </div>
        ) : (
          <motion.div
            key={card.id}
            initial={{ opacity: 0, y: 28, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={
              animationsEnabled
                ? { type: "spring", stiffness: 250, damping: 22 }
                : { duration: 0.01 }
            }
          >
            <SassyCard
              kind="surprise"
              isSurpriseSpecial
              text={card.text}
              cardNumber={cardIdx + 1}
              totalCards={SURPRISE_CARDS.length}
              flipped={flipped}
              draggable
              onThrowNext={shuffleAndDraw}
            />
          </motion.div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            disabled={shuffling}
            className="min-h-[52px] rounded-xl border border-border bg-secondary/85 px-4 text-sm font-medium text-foreground disabled:opacity-40"
          >
            Turn over
          </button>
          <button
            type="button"
            onClick={shuffleAndDraw}
            disabled={shuffling}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40"
          >
            <Shuffle className="h-4 w-4" />
            Shuffle & draw
          </button>
        </div>
      </div>
    </div>
  );
}