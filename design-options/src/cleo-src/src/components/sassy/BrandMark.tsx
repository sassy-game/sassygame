import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";

export function SassyMark({ className = "h-7 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 52" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="sassyFlameS" x1="18" y1="2" x2="18" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff2e4c" />
          <stop offset="52%" stopColor="#c8102e" />
          <stop offset="100%" stopColor="#8a091f" />
        </linearGradient>
      </defs>
      <path
        d="M23.5 2.5C15.5 7.5 11 14.5 12.2 21.8C13.3 28.4 20.6 31.4 20.2 38.2C19.8 43.2 16 47.4 11.5 49.8C20.2 46.8 26.8 39.2 26.2 30.8C25.6 22.8 18.2 19.6 18.8 12.6C19.2 8.2 21.2 5.2 23.5 2.5Z"
        fill="url(#sassyFlameS)"
      />
    </svg>
  );
}

export function SassyLogo({
  stacked = false,
  size = "md",
}: {
  stacked?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const markSize = size === "lg" ? "h-11 w-8" : size === "sm" ? "h-6 w-4" : "h-7 w-5";
  const textSize =
    size === "lg" ? "text-2xl tracking-[0.06em]" : size === "sm" ? "text-base tracking-[0.04em]" : "text-lg tracking-[0.05em]";

  return (
    <span
      className={`inline-flex items-center ${stacked ? "flex-col gap-1.5" : "gap-2"} select-none`}
    >
      <SassyMark className={markSize} />
      <span className={`font-sans font-normal lowercase text-foreground ${textSize}`}>
        sassygame
      </span>
    </span>
  );
}

interface MotionPrefContextValue {
  systemReduced: boolean;
  animationsEnabled: boolean;
  enableAnimations: () => void;
  toggleAnimations: () => void;
}

const MotionPrefContext = createContext<MotionPrefContextValue>({
  systemReduced: false,
  animationsEnabled: true,
  enableAnimations: () => {},
  toggleAnimations: () => {},
});

const STORAGE_KEY = "sassygame_play_animations";

export function MotionPreferenceProvider({ children }: { children: ReactNode }) {
  const [systemReduced, setSystemReduced] = useState(false);
  const [overridePlay, setOverridePlay] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setSystemReduced(mq.matches);
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "true") setOverridePlay(true);
    if (saved === "false") setOverridePlay(false);

    const onChange = (e: MediaQueryListEvent) => setSystemReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const animationsEnabled = overridePlay !== null ? overridePlay : !systemReduced;

  const enableAnimations = () => {
    setOverridePlay(true);
    window.localStorage.setItem(STORAGE_KEY, "true");
  };

  const toggleAnimations = () => {
    const next = !animationsEnabled;
    setOverridePlay(next);
    window.localStorage.setItem(STORAGE_KEY, String(next));
  };

  return (
    <MotionPrefContext.Provider
      value={{ systemReduced, animationsEnabled, enableAnimations, toggleAnimations }}
    >
      <MotionConfig reducedMotion={animationsEnabled ? "never" : "always"}>
        {children}
      </MotionConfig>
    </MotionPrefContext.Provider>
  );
}

export function useMotionPreference() {
  return useContext(MotionPrefContext);
}

export function ReducedMotionBanner() {
  const { systemReduced, animationsEnabled, enableAnimations } = useMotionPreference();
  if (!systemReduced || animationsEnabled) return null;

  return (
    <div
      role="status"
      className="mx-4 mt-2 flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/90 px-3.5 py-2 text-xs text-foreground"
    >
      <span>Animations are paused on this device</span>
      <button
        type="button"
        onClick={enableAnimations}
        className="min-h-[44px] shrink-0 rounded-full border border-primary/60 bg-primary/20 px-4 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-primary/35"
      >
        Play them
      </button>
    </div>
  );
}