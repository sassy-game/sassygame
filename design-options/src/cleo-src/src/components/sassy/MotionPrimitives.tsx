import { motion } from "framer-motion";
import { KIND_META, type PackKind } from "@/data/sassyData";
import { useMotionPreference } from "./BrandMark";
import { CardBackArt } from "./CardBacks";

/**
 * Animated physical shuffle sequence — cards split left/right, interleave, and settle.
 */
export function ShuffleDeckVisual({
  kind,
  shuffling,
}: {
  kind: PackKind;
  shuffling: boolean;
}) {
  const { animationsEnabled } = useMotionPreference();
  const cards = [0, 1, 2, 3];

  return (
    <div className="relative mx-auto h-[260px] w-[186px]">
      {cards.map((idx) => {
        const isEven = idx % 2 === 0;
        return (
          <motion.div
            key={idx}
            className="absolute inset-0"
            animate={
              shuffling && animationsEnabled
                ? {
                    x: [0, isEven ? -56 : 56, isEven ? 14 : -14, 0],
                    y: [idx * 3, -10, idx * 2, idx * 3],
                    rotate: [idx * 1.2 - 1.8, isEven ? -11 : 11, isEven ? 3 : -3, idx * 1.2 - 1.8],
                    scale: [1, 0.97, 1.02, 1],
                  }
                : {
                    x: idx * 2 - 3,
                    y: idx * 3,
                    rotate: idx * 1.2 - 1.8,
                    scale: 1,
                  }
            }
            transition={
              animationsEnabled
                ? {
                    duration: 0.62,
                    ease: [0.22, 1, 0.36, 1],
                    delay: idx * 0.04,
                  }
                : { duration: 0.01 }
            }
            style={{ zIndex: cards.length - idx }}
          >
            <CardBackArt kind={kind} compact />
          </motion.div>
        );
      })}
    </div>
  );
}

/**
 * Two face-down cards that turn over together in This or That after a sensual pause.
 */
export function RevealPairCards({
  revealed,
  pick1,
  pick2,
  prompt,
}: {
  revealed: boolean;
  pick1: string;
  pick2: string;
  prompt: string;
}) {
  const { animationsEnabled } = useMotionPreference();
  const rim = KIND_META["this-or-that"].accentHex;
  const match = pick1 === pick2;

  const transition = animationsEnabled
    ? { type: "spring" as const, stiffness: 190, damping: 21, mass: 0.95 }
    : { duration: 0.01 };

  const items = [
    { label: "Player 1", value: pick1, delay: 0 },
    { label: "Player 2", value: pick2, delay: animationsEnabled ? 0.08 : 0 },
  ];

  return (
    <div className="space-y-4">
      <p className="text-center font-display text-xs tracking-[0.2em] uppercase text-rose">
        {prompt}
      </p>
      <div className="grid grid-cols-2 gap-3" style={{ perspective: "1100px" }}>
        {items.map((item) => (
          <motion.div
            key={item.label}
            animate={{ rotateY: revealed ? 0 : 180 }}
            initial={{ rotateY: 180 }}
            transition={{ ...transition, delay: item.delay }}
            className="preserve-3d relative h-[228px] w-full"
          >
            {/* Front (revealed pick) */}
            <div
              className="backface-hidden sassy-plaque sassy-plaque-silk absolute inset-0 flex flex-col justify-between rounded-[20px] p-4"
              style={{
                border: `1px solid ${match ? "#c8102e" : `${rim}75`}`,
                boxShadow: match
                  ? "0 18px 36px -14px rgba(200,16,46,0.45), inset 0 1px 0 rgba(255,255,255,0.22)"
                  : "0 18px 36px -14px rgba(0,0,0,0.8), inset 0 1px 0 rgba(232,160,180,0.3)",
              }}
            >
              <span className="text-xs font-medium tracking-[0.14em] uppercase text-muted-foreground">
                {item.label}
              </span>
              <p className="font-display text-xl leading-snug font-medium text-foreground">
                {item.value}
              </p>
              <span className="text-xs text-rose">{match ? "Matched" : "Different"}</span>
            </div>

            {/* Back (face down before reveal) */}
            <div
              className="backface-hidden absolute inset-0"
              style={{ transform: "rotateY(180deg)" }}
            >
              <CardBackArt kind="this-or-that" compact />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}