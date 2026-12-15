import { useRef, useState, type ReactNode } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type PanInfo,
} from "framer-motion";
import { KIND_META, type PackKind } from "@/data/sassyData";
import { useMotionPreference } from "./BrandMark";
import { CardBackArt, KindGlyph } from "./CardBacks";

export interface SassyCardProps {
  kind: PackKind;
  text: string;
  cardNumber: number;
  totalCards: number;
  level?: (1 | 2 | 3 | 4 | 5) | undefined;
  subtitle?: string | undefined;
  isSurpriseSpecial?: boolean;
  flipped?: boolean;
  onFlip?: (() => void) | undefined;
  draggable?: boolean;
  onThrowNext?: (() => void) | undefined;
  onThrowPrev?: (() => void) | undefined;
  footer?: ReactNode | undefined;
  heightClass?: string;
  breathe?: boolean;
}

const LEVEL_WORDS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Light",
  2: "Warm",
  3: "Bold",
  4: "Intimate",
  5: "Deep",
};

/**
 * Visual deepening intensity for Question levels 1–5:
 * Engraved rings tighten, rim brightens, inner ember glow deepens.
 */
function getLevelVisual(level: 1 | 2 | 3 | 4 | 5) {
  const rimOpacity = [0.42, 0.55, 0.72, 0.86, 1][level - 1] ?? 0.6;
  const glowOpacity = [0.1, 0.16, 0.24, 0.34, 0.44][level - 1] ?? 0.2;
  const ringScale = [1.18, 1.08, 0.98, 0.88, 0.78][level - 1] ?? 1;
  return { rimOpacity, glowOpacity, ringScale };
}

export function SassyCard({
  kind,
  text,
  cardNumber,
  totalCards,
  level,
  subtitle,
  isSurpriseSpecial = false,
  flipped = false,
  onFlip,
  draggable = false,
  onThrowNext,
  onThrowPrev,
  footer,
  heightClass = "min-h-[396px]",
  breathe = true,
}: SassyCardProps) {
  const { animationsEnabled } = useMotionPreference();
  const cardRef = useRef<HTMLDivElement>(null);

  // Drag physics
  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const dragRotate = useTransform(dragX, [-220, 0, 220], [-14, 0, 14]);
  const dragOpacity = useTransform(dragX, [-260, -140, 0, 140, 260], [0.5, 0.95, 1, 0.95, 0.5]);

  // Touch tilt & specular sheen
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const smoothTiltX = useSpring(tiltX, { stiffness: 260, damping: 24 });
  const smoothTiltY = useSpring(tiltY, { stiffness: 260, damping: 24 });
  const [sheenPos, setSheenPos] = useState({ x: 25, y: 18, active: false });

  const meta = KIND_META[kind];
  const rimColor = isSurpriseSpecial ? "#f0a9dc" : meta.accentHex;
  const levelVis = level ? getLevelVisual(level) : null;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!animationsEnabled || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    tiltY.set((px - 0.5) * 9);
    tiltX.set((0.5 - py) * 9);
    setSheenPos({ x: Math.round(px * 100), y: Math.round(py * 100), active: true });
  };

  const handlePointerLeave = () => {
    tiltX.set(0);
    tiltY.set(0);
    setSheenPos((prev) => ({ ...prev, active: false }));
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const threshold = 95;
    const velocityThreshold = 420;
    if (info.offset.x < -threshold || info.velocity.x < -velocityThreshold) {
      onThrowNext?.();
    } else if (info.offset.x > threshold || info.velocity.x > velocityThreshold) {
      onThrowPrev?.();
    }
  };

  const flipTransition = animationsEnabled
    ? { type: "spring" as const, stiffness: 210, damping: 22, mass: 0.9 }
    : { duration: 0.01 };

  return (
    <div className="relative w-full" style={{ perspective: "1200px" }}>
      {/* Ambient deepening halo behind card for Question levels */}
      {levelVis && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-3 rounded-[32px] blur-2xl transition-opacity duration-500 ${
            animationsEnabled && breathe ? "sassy-halo-breathe" : ""
          }`}
          style={{
            background: `radial-gradient(circle at 50% 50%, ${rimColor}, transparent 70%)`,
            opacity: levelVis.glowOpacity,
          }}
        />
      )}

      <motion.div
        ref={cardRef}
        drag={draggable ? "x" : false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.68}
        {...(draggable ? { onDragEnd: handleDragEnd } : {})}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        {...(animationsEnabled && !draggable ? { whileTap: { scale: 0.985 } } : {})}
        style={{
          x: draggable ? dragX : 0,
          y: draggable ? dragY : 0,
          rotate: draggable ? dragRotate : 0,
          opacity: draggable ? dragOpacity : 1,
          rotateX: animationsEnabled ? smoothTiltX : 0,
          rotateY: animationsEnabled ? smoothTiltY : 0,
          transformStyle: "preserve-3d",
        }}
        className={`relative w-full touch-pan-y select-none ${
          animationsEnabled && breathe && !draggable && !footer ? "sassy-breathe-slow" : ""
        }`}
      >
        {/* Two-sided 3D flip wrapper */}
        <motion.div
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={flipTransition}
          onClick={onFlip}
          className={`preserve-3d relative w-full ${heightClass} ${onFlip ? "cursor-pointer" : ""}`}
        >
          {/* FRONT FACE */}
          <div
            className="backface-hidden sassy-plaque sassy-plaque-silk relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[28px] p-6"
            style={{
              minHeight: "inherit",
              border: isSurpriseSpecial
                ? `1.5px solid ${rimColor}`
                : `1px solid color-mix(in srgb, ${rimColor} ${Math.round(
                    (levelVis?.rimOpacity ?? 0.62) * 100,
                  )}%, transparent)`,
              boxShadow: isSurpriseSpecial
                ? `0 22px 50px -16px rgba(0,0,0,0.9), inset 0 1px 0 #ffffff40, 0 0 28px ${rimColor}38`
                : `0 22px 48px -18px rgba(0,0,0,0.88), inset 0 1px 0 ${rimColor}66, inset 0 0 24px ${rimColor}14`,
            }}
          >
            {/* Moving specular touch highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              style={{
                opacity: sheenPos.active ? 0.95 : 0.45,
                background: `radial-gradient(65% 55% at ${sheenPos.x}% ${sheenPos.y}%, ${rimColor}28 0%, rgba(244,236,232,0.06) 36%, transparent 72%)`,
              }}
            />

            {/* Engraved inner frame and the signature lacquer edge light */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[10px] rounded-[20px]"
              style={{
                border: isSurpriseSpecial
                  ? `1px dashed ${rimColor}75`
                  : `1px solid ${rimColor}28`,
              }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-16 right-0 h-28 w-[2px]"
              style={{ background: rimColor, boxShadow: `0 0 20px ${rimColor}` }}
            />
            {!levelVis && (
              <KindGlyph
                kind={isSurpriseSpecial ? "surprise" : kind}
                className="pointer-events-none absolute -right-10 -bottom-10 h-48 w-48 opacity-[0.055]"
              />
            )}

            {/* Subtle deepening aperture rings behind Question face */}
            {levelVis && (
              <svg
                aria-hidden="true"
                viewBox="0 0 300 300"
                fill="none"
                className="pointer-events-none absolute top-1/2 left-1/2 h-[260px] w-[260px] -translate-x-1/2 -translate-y-1/2 transition-transform duration-500"
                style={{
                  transform: `translate(-50%, -50%) scale(${levelVis.ringScale})`,
                  opacity: 0.14 + (level ?? 1) * 0.04,
                }}
              >
                <circle cx="150" cy="150" r="128" stroke={rimColor} strokeWidth="0.8" />
                <circle cx="150" cy="150" r="96" stroke={rimColor} strokeWidth="0.9" />
                <circle cx="150" cy="150" r="64" stroke={rimColor} strokeWidth="1" />
              </svg>
            )}

            {/* Top meta bar: kind glyph + label + card number */}
            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KindGlyph kind={isSurpriseSpecial ? "surprise" : kind} className="h-4 w-4 shrink-0" />
                <span className="font-display text-xs font-medium tracking-[0.18em] uppercase text-foreground/90">
                  {isSurpriseSpecial ? "SURPRISE TASK" : meta.shortLabel}
                </span>
              </div>
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                {cardNumber} / {totalCards}
              </span>
            </div>

            {/* Main card prompt — guaranteed >= 18px, never truncated, high contrast >= 4.5:1 */}
            <div className="relative z-10 my-auto flex flex-col items-start justify-center py-6">
              {subtitle && (
                <p className="mb-2.5 text-xs font-medium tracking-[0.14em] uppercase text-rose">
                  {subtitle}
                </p>
              )}
              <p
                className="font-sans text-[23px] leading-[1.32] font-light tracking-[-0.025em] text-foreground sm:text-[24px]"
                style={{ overflowWrap: "anywhere" }}
              >
                {text}
              </p>
            </div>

            {/* Bottom area: Level indicator (mark + text) and/or custom footer */}
            <div className="relative z-10 flex flex-col gap-3">
              {level && (
                <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3.5">
                  <div
                    className="flex items-center gap-1.5"
                    aria-label={`Level ${level} of 5, ${LEVEL_WORDS[level]}`}
                  >
                    {[1, 2, 3, 4, 5].map((step) => {
                      const filled = step <= level;
                      return (
                        <span
                          key={step}
                          className="block rounded-full transition-all duration-300"
                          style={{
                            width: filled ? "18px" : "8px",
                            height: "5px",
                            backgroundColor: filled ? rimColor : "rgba(244,236,232,0.22)",
                          }}
                        />
                      );
                    })}
                  </div>
                  <span className="text-xs font-medium text-foreground/90">
                    Level {level} of 5 · {LEVEL_WORDS[level]}
                  </span>
                </div>
              )}
              {footer}
            </div>
          </div>

          {/* BACK FACE (rotated 180deg) */}
          <div
            className="backface-hidden absolute inset-0 h-full w-full"
            style={{ transform: "rotateY(180deg)" }}
          >
            <CardBackArt kind={isSurpriseSpecial ? "surprise" : kind} />
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}