import { WORLD_OF_KIND } from "@/domain/game-kinds";
import type { Pack } from "@/domain/packs";

const HEX = /^#[0-9a-f]{6}$/i;

/** The pack's world colours, and its own accent when it has a valid one. */
export function PackWorld({ pack, children }: { pack: Pick<Pack, "kind" | "accent">; children: React.ReactNode }) {
  const accent = pack.accent && HEX.test(pack.accent) ? pack.accent : null;
  return (
    <div data-world={WORLD_OF_KIND[pack.kind]} style={accent ? ({ "--accent": accent } as React.CSSProperties) : undefined}>
      {children}
    </div>
  );
}
