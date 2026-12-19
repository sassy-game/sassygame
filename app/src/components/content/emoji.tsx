"use client";

import { useState } from "react";
import { emojiSrc } from "@/lib/emoji";

/**
 * One emoji as Noto's picture (see lib/emoji.ts). The emoji itself is the picture's text: a screen reader says it, a
 * copy keeps it. A picture the set does not have (an emoji newer than the set) shows the device's own emoji instead,
 * also when it failed before the page came alive.
 */
export function EmojiPicture({ emoji, file }: { emoji: string; file: string }) {
  const [missing, setMissing] = useState(false);
  if (missing) return emoji;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a tiny fixed picture in running text, not a photo
    <img
      className="sg-emoji"
      src={emojiSrc(file)}
      alt={emoji}
      width={72}
      height={72}
      draggable={false}
      decoding="async"
      loading="lazy"
      onError={() => setMissing(true)}
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) setMissing(true);
      }}
    />
  );
}
