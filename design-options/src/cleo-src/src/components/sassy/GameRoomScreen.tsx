import { useEffect, useState } from "react";
import { ArrowLeft, Check, Clock, Pause, Play, RotateCcw } from "lucide-react";
import { GAME_ROOM_SCENARIO } from "@/data/sassyData";
import { SassyCard } from "./SassyCard";

export function GameRoomScreen({
  initialStep,
  onNavigate,
}: {
  initialStep?: number | undefined;
  onNavigate: (hash: string) => void;
}) {
  const [inPlay, setInPlay] = useState(Boolean(initialStep));
  const [minutes, setMinutes] = useState(20);
  const [secondsLeft, setSecondsLeft] = useState(20 * 60);
  const [running, setRunning] = useState(Boolean(initialStep));
  const [stepIdx, setStepIdx] = useState(
    initialStep ? Math.max(0, Math.min(3, initialStep - 1)) : 0,
  );
  const [checkedScene, setCheckedScene] = useState<Record<string, boolean>>({
    glasses: true,
    light: true,
    music: false,
  });

  useEffect(() => {
    if (!inPlay || !running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [inPlay, running]);

  const startScenario = () => {
    setSecondsLeft(minutes * 60);
    setStepIdx(0);
    setInPlay(true);
    setRunning(true);
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const currentStep = GAME_ROOM_SCENARIO.steps[stepIdx] ?? GAME_ROOM_SCENARIO.steps[0]!;

  if (inPlay) {
    return (
      <div className="flex min-h-full flex-col px-4 pt-4 pb-10">
        <header className="flex items-center justify-between pb-4">
          <button
            type="button"
            onClick={() => setInPlay(false)}
            aria-label="Back to scenario overview"
            className="sassy-icon-button"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="text-center">
            <p className="font-display text-xs tracking-[0.2em] uppercase text-lavender">
              GAME ROOM
            </p>
            <p className="text-xs font-medium text-foreground">
              Step {stepIdx + 1} of {GAME_ROOM_SCENARIO.steps.length}
            </p>
          </div>
          <div className="w-11" />
        </header>

        {/* Live Timer Bar */}
        <div className="mb-5 flex items-center justify-between rounded-2xl border border-lavender/35 bg-secondary/60 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 text-lavender" />
            <span className="font-display text-2xl font-medium tabular-nums text-foreground">
              {mins}:{secs}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              aria-label={running ? "Pause timer" : "Resume timer"}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background/70 text-foreground"
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setSecondsLeft(minutes * 60)}
              aria-label="Reset timer"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background/70 text-foreground"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Current Act Card */}
        <div className="flex flex-1 flex-col justify-center">
          <SassyCard
            kind="game-room"
            subtitle={`Step ${currentStep.number} · ${currentStep.title}`}
            text={currentStep.prompt}
            cardNumber={currentStep.number}
            totalCards={GAME_ROOM_SCENARIO.steps.length}
            draggable
            onThrowNext={() =>
              setStepIdx((i) => Math.min(GAME_ROOM_SCENARIO.steps.length - 1, i + 1))
            }
            onThrowPrev={() => setStepIdx((i) => Math.max(0, i - 1))}
          />
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="min-h-[52px] rounded-xl border border-border bg-secondary/85 px-4 text-sm font-medium text-foreground disabled:opacity-40"
          >
            Previous step
          </button>
          {stepIdx < GAME_ROOM_SCENARIO.steps.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => i + 1)}
              className="sassy-primary-button px-4 text-sm"
            >
              Next step
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate("#/")}
              className="sassy-primary-button px-4 text-sm"
            >
              Finish scene
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full space-y-6 px-4 pt-4 pb-12">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => onNavigate("#/")}
          aria-label="Back to Home"
          className="sassy-icon-button"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="font-display text-xs tracking-[0.22em] uppercase text-lavender">
          GAME ROOM
        </span>
        <div className="w-11" />
      </header>

      <section className="space-y-3">
        <h1 className="font-display text-3xl font-normal tracking-tight text-foreground">
          {GAME_ROOM_SCENARIO.title}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{GAME_ROOM_SCENARIO.intro}</p>
      </section>

      {/* Set the scene */}
      <section className="space-y-3">
        <h2 className="font-display text-xs font-medium tracking-[0.2em] uppercase text-lavender">
          Set the scene
        </h2>
        <div className="space-y-2">
          {GAME_ROOM_SCENARIO.sceneItems.map((item) => {
            const checked = Boolean(checkedScene[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setCheckedScene((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                }
                className="flex min-h-[56px] w-full items-start gap-3 rounded-2xl border border-border/80 bg-secondary/50 p-3.5 text-left"
              >
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                    checked
                      ? "border-lavender bg-lavender/25 text-foreground"
                      : "border-border bg-background/50"
                  }`}
                >
                  {checked && <Check className="h-3.5 w-3.5" />}
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.detail}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Three rules */}
      <section className="space-y-2.5">
        <h2 className="font-display text-xs font-medium tracking-[0.2em] uppercase text-muted-foreground">
          Three rules
        </h2>
        <ol className="space-y-2 text-sm text-foreground/90">
          {GAME_ROOM_SCENARIO.rules.map((rule, i) => (
            <li key={rule} className="flex gap-3 rounded-xl bg-secondary/35 px-3.5 py-2.5">
              <span className="font-display text-xs font-semibold text-lavender">0{i + 1}</span>
              <span className="leading-relaxed">{rule}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Four numbered steps */}
      <section className="space-y-2.5">
        <h2 className="font-display text-xs font-medium tracking-[0.2em] uppercase text-muted-foreground">
          Four steps
        </h2>
        <div className="space-y-2">
          {GAME_ROOM_SCENARIO.steps.map((step) => (
            <div
              key={step.number}
              className="flex items-center gap-3 rounded-xl border border-border/60 bg-secondary/30 px-3.5 py-3"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-lavender/50 font-display text-xs font-medium text-lavender">
                {step.number}
              </span>
              <p className="text-sm font-medium text-foreground">{step.title}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Timer 10–30 min */}
      <section className="space-y-3 rounded-2xl border border-lavender/35 bg-secondary/50 p-4">
        <div className="flex items-center justify-between">
          <label htmlFor="gameroom-timer" className="text-sm font-medium text-foreground">
            Scenario timer
          </label>
          <span className="font-display text-lg font-medium tabular-nums text-lavender">
            {minutes} min
          </span>
        </div>
        <input
          id="gameroom-timer"
          type="range"
          min={10}
          max={30}
          step={5}
          value={minutes}
          onChange={(e) => setMinutes(Number(e.target.value))}
          className="h-2 w-full cursor-pointer accent-primary"
        />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>10 min</span>
          <span>20 min</span>
          <span>30 min</span>
        </div>
      </section>

      {/* One main button */}
      <button
        type="button"
        onClick={startScenario}
        className="sassy-primary-button w-full px-5 text-base"
      >
        Start scenario ({minutes} min)
      </button>
    </div>
  );
}