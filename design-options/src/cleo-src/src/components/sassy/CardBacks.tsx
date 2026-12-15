import { motion } from "framer-motion";
import { KIND_META, type PackKind } from "@/data/sassyData";
import { useMotionPreference } from "./BrandMark";

/**
 * Engraved contour glyph — shared architectural line family across all 6 pack kinds.
 * Used small on the card face and full-scale on the obsidian metal card back.
 */
export function KindGlyph({
  kind,
  className = "h-4 w-4",
}: {
  kind: PackKind;
  className?: string;
}) {
  const stroke = KIND_META[kind].accentHex;
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      {kind === "questions" && (
        <>
          <circle cx="16" cy="16" r="12" stroke={stroke} strokeWidth="1.5" opacity="0.65" />
          <circle cx="16" cy="16" r="7.5" stroke={stroke} strokeWidth="1.5" />
          <circle cx="16" cy="16" r="2.5" fill={stroke} />
        </>
      )}
      {kind === "this-or-that" && (
        <>
          <path d="M12 6C7 10 7 22 12 26" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M20 6C25 10 25 22 20 26" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <line x1="16" y1="7" x2="16" y2="25" stroke={stroke} strokeWidth="1.2" opacity="0.55" />
        </>
      )}
      {kind === "guess" && (
        <>
          <path
            d="M4 16C8 10 12 8 16 8C20 8 24 10 28 16C24 22 20 24 16 24C12 24 8 22 4 16Z"
            stroke={stroke}
            strokeWidth="1.5"
          />
          <circle cx="16" cy="16" r="3.5" stroke={stroke} strokeWidth="1.5" />
        </>
      )}
      {kind === "challenge" && (
        <>
          <path d="M7 25L25 7" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M14 7H25V18" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="9.5" cy="12" r="2" fill={stroke} opacity="0.85" />
        </>
      )}
      {kind === "surprise" && (
        <>
          <path
            d="M16 3L18.6 13.4L29 16L18.6 18.6L16 29L13.4 18.6L3 16L13.4 13.4L16 3Z"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="16" r="2" fill={stroke} />
        </>
      )}
      {kind === "game-room" && (
        <>
          <path d="M8 26V14C8 9.6 11.6 6 16 6C20.4 6 24 9.6 24 14V26" stroke={stroke} strokeWidth="1.6" />
          <line x1="5" y1="26" x2="27" y2="26" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M12.5 26V15.5C12.5 13.6 14.1 12 16 12C17.9 12 19.5 13.6 19.5 15.5V26" stroke={stroke} strokeWidth="1.2" opacity="0.65" />
        </>
      )}
    </svg>
  );
}

/**
 * Full obsidian-metal card back with rim-lit bevel and engraved contour geometry.
 * Every kind is immediately identifiable without reading a word.
 */
export function CardBackArt({
  kind,
  compact = false,
}: {
  kind: PackKind;
  compact?: boolean;
}) {
  const meta = KIND_META[kind];
  const rim = meta.accentHex;

  return (
    <div
      className="sassy-plaque sassy-plaque-silk relative h-full w-full overflow-hidden rounded-[28px]"
      style={{
        border: `1px solid ${rim}55`,
        boxShadow: `0 18px 40px -16px rgba(0,0,0,0.85), inset 0 1px 0 ${rim}66, inset 0 0 28px ${rim}18`,
      }}
    >
      {/* Rim-light corner sheen */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(85% 65% at 14% 8%, ${rim}2e 0%, transparent 58%), radial-gradient(70% 60% at 88% 92%, ${rim}24 0%, transparent 56%)`,
        }}
      />

      {/* Lacquer edge light and precision-engraved inner bevel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-12 right-0 h-28 w-[2px]"
        style={{ background: rim, boxShadow: `0 0 18px ${rim}` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[10px] rounded-[20px]"
        style={{ border: `1px solid ${rim}38` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20 blur-3xl"
        style={{ background: rim }}
      />

      {/* Full-bleed engraved architectural vector per pack kind */}
      <svg
        viewBox="0 0 260 360"
        fill="none"
        className="relative z-10 h-full w-full"
        aria-hidden="true"
      >
        {kind === "questions" && (
          <g stroke={rim}>
            <circle cx="130" cy="180" r="102" strokeWidth="0.9" opacity="0.28" />
            <circle cx="130" cy="180" r="78" strokeWidth="1.1" opacity="0.45" />
            <circle cx="130" cy="180" r="54" strokeWidth="1.35" opacity="0.72" />
            <circle cx="130" cy="180" r="30" strokeWidth="1.6" opacity="0.95" />
            <circle cx="130" cy="180" r="7" fill={rim} />
            <line x1="130" y1="42" x2="130" y2="96" strokeWidth="0.9" opacity="0.45" />
            <line x1="130" y1="264" x2="130" y2="318" strokeWidth="0.9" opacity="0.45" />
          </g>
        )}

        {kind === "this-or-that" && (
          <g stroke={rim}>
            <path d="M98 76C48 118 48 242 98 284" strokeWidth="1.6" strokeLinecap="round" opacity="0.95" />
            <path d="M162 76C212 118 212 242 162 284" strokeWidth="1.6" strokeLinecap="round" opacity="0.95" />
            <path d="M112 106C78 138 78 222 112 254" strokeWidth="1.1" strokeLinecap="round" opacity="0.48" />
            <path d="M148 106C182 138 182 222 148 254" strokeWidth="1.1" strokeLinecap="round" opacity="0.48" />
            <line x1="130" y1="62" x2="130" y2="298" strokeWidth="1" strokeDasharray="4 6" opacity="0.55" />
            <circle cx="88" cy="180" r="4.5" fill={rim} />
            <circle cx="172" cy="180" r="4.5" fill={rim} />
          </g>
        )}

        {kind === "guess" && (
          <g stroke={rim}>
            <path
              d="M36 180C70 124 102 106 130 106C158 106 190 124 224 180C190 236 158 254 130 254C102 254 70 236 36 180Z"
              strokeWidth="1.5"
              opacity="0.9"
            />
            <path
              d="M66 180C88 144 110 132 130 132C150 132 172 144 194 180C172 216 150 228 130 228C110 228 88 216 66 180Z"
              strokeWidth="1"
              opacity="0.48"
            />
            <polygon points="130,148 156,180 130,212 104,180" strokeWidth="1.4" opacity="0.95" />
            <circle cx="130" cy="180" r="5" fill={rim} />
            <line x1="130" y1="54" x2="130" y2="106" strokeWidth="0.9" opacity="0.4" />
            <line x1="130" y1="254" x2="130" y2="306" strokeWidth="0.9" opacity="0.4" />
          </g>
        )}

        {kind === "challenge" && (
          <g stroke={rim}>
            <path d="M52 278L208 82" strokeWidth="2.1" strokeLinecap="round" opacity="0.95" />
            <path d="M74 294L216 116" strokeWidth="1.1" strokeLinecap="round" opacity="0.5" />
            <path d="M44 244L186 66" strokeWidth="1.1" strokeLinecap="round" opacity="0.5" />
            <path d="M138 82H208V152" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.88" />
            <path d="M122 278H52V208" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" />
            <circle cx="130" cy="180" r="24" strokeWidth="1.2" opacity="0.7" />
          </g>
        )}

        {kind === "surprise" && (
          <g stroke={rim}>
            <path
              d="M130 58L146 156L222 180L146 204L130 302L114 204L38 180L114 156L130 58Z"
              strokeWidth="1.6"
              strokeLinejoin="round"
              opacity="0.96"
            />
            <path
              d="M78 112L122 164M182 112L138 164M78 248L122 196M182 248L138 196"
              strokeWidth="1.1"
              strokeLinecap="round"
              opacity="0.6"
            />
            <circle cx="130" cy="180" r="64" strokeWidth="0.9" strokeDasharray="3 7" opacity="0.45" />
            <circle cx="130" cy="180" r="6" fill={rim} />
          </g>
        )}

        {kind === "game-room" && (
          <g stroke={rim}>
            <path d="M62 296V154C62 116 92.4 86 130 86C167.6 86 198 116 198 154V296" strokeWidth="1.6" opacity="0.92" />
            <path d="M84 296V162C84 136 104.6 116 130 116C155.4 116 176 136 176 162V296" strokeWidth="1.2" opacity="0.6" />
            <path d="M106 296V172C106 158 116.7 148 130 148C143.3 148 154 158 154 172V296" strokeWidth="1" opacity="0.38" />
            <line x1="44" y1="296" x2="216" y2="296" strokeWidth="1.5" strokeLinecap="round" opacity="0.88" />
            <circle cx="130" cy="176" r="4.5" fill={rim} />
          </g>
        )}
      </svg>

      {/* Subtle engraved top/bottom micro-marks */}
      {!compact && (
        <>
          <span
            className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 font-sans text-xs tracking-[0.22em] uppercase"
            style={{ color: `${rim}cc` }}
          >
            {meta.shortLabel}
          </span>
          <span
            className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 font-sans text-xs tracking-[0.18em] lowercase text-muted-foreground"
          >
            sassygame
          </span>
        </>
      )}
    </div>
  );
}

/**
 * Physical stacked deck representation for Worlds, Store, My Games, and Pack Detail (with Fan!).
 */
export function DeckStack({
  kind,
  fanned = false,
  size = "md",
  onClick,
  ariaLabel,
}: {
  kind: PackKind;
  fanned?: boolean;
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const { animationsEnabled } = useMotionPreference();
  const rim = KIND_META[kind].accentHex;

  const dims =
    size === "lg"
      ? "h-[248px] w-[176px]"
      : size === "sm"
        ? "h-[116px] w-[82px]"
        : "h-[176px] w-[126px]";

  const spring = animationsEnabled
    ? { type: "spring" as const, stiffness: 260, damping: 22, mass: 0.9 }
    : { duration: 0.01 };

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={ariaLabel}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`relative mx-auto select-none ${dims} ${onClick ? "cursor-pointer" : ""}`}
    >
      {/* Back-most card */}
      <motion.div
        className="absolute inset-0 rounded-[28px]"
        animate={
          fanned
            ? { x: -46, y: 12, rotate: -16, scale: 0.96 }
            : { x: 6, y: 8, rotate: 2.5, scale: 0.97 }
        }
        transition={spring}
        style={{
          background: "linear-gradient(160deg, #1b1018 0%, #120910 100%)",
          border: `1px solid ${rim}38`,
        }}
      />
      {/* Middle-back card */}
      <motion.div
        className="absolute inset-0 rounded-[28px]"
        animate={
          fanned
            ? { x: 46, y: 12, rotate: 16, scale: 0.96 }
            : { x: 3, y: 4, rotate: 1.2, scale: 0.985 }
        }
        transition={spring}
        style={{
          background: "linear-gradient(160deg, #20121c 0%, #150b12 100%)",
          border: `1px solid ${rim}48`,
        }}
      />
      {/* Subtle side card when fanned */}
      {size === "lg" && (
        <>
          <motion.div
            className="absolute inset-0 rounded-[28px]"
            animate={
              fanned
                ? { x: -24, y: 4, rotate: -8, scale: 0.98 }
                : { x: 1.5, y: 2, rotate: 0.5, scale: 0.99 }
            }
            transition={spring}
            style={{
              background: "linear-gradient(160deg, #24141f 0%, #160c13 100%)",
              border: `1px solid ${rim}55`,
            }}
          />
          <motion.div
            className="absolute inset-0 rounded-[28px]"
            animate={
              fanned
                ? { x: 24, y: 4, rotate: 8, scale: 0.98 }
                : { x: -1, y: 1, rotate: -0.4, scale: 0.995 }
            }
            transition={spring}
            style={{
              background: "linear-gradient(160deg, #24141f 0%, #160c13 100%)",
              border: `1px solid ${rim}55`,
            }}
          />
        </>
      )}
      {/* Top card showing the kind's engraved back */}
      <motion.div
        className="relative z-10 h-full w-full"
        animate={fanned ? { y: -6, scale: 1.02 } : { y: 0, scale: 1 }}
        transition={spring}
      >
        <CardBackArt kind={kind} compact={size === "sm"} />
      </motion.div>
    </div>
  );
}