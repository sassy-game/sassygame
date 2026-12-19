import { Fragment } from "react";
import { splitEmoji } from "@/lib/emoji";
import { EmojiPicture } from "./emoji";

/**
 * A text the owner wrote (a card, a pack's name, a journal post), with its emoji as Noto's pictures, so it looks the
 * same on every phone (lib/emoji.ts). Text without emoji stays a plain string. Works on the server and in the browser.
 */
export function EmojiText({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  const pieces = splitEmoji(text);
  if (pieces.length === 1 && "text" in pieces[0]) return text;
  return pieces.map((p, i) => <Fragment key={i}>{"emoji" in p ? <EmojiPicture emoji={p.emoji} file={p.file} /> : p.text}</Fragment>);
}
