// Comments from the design review pages (/design, the comment button in public/design/feedback.js) on their way to
// the team's Telegram. This file only reads and words a comment; the route (api/design-feedback) sends it.
// Plain text only (no parse_mode), so nothing a visitor types can change how the message looks.

export const FEEDBACK_LIMIT_BYTES = 20_000;

const MOODS: Record<string, string> = { like: "👍 Meeldib", dislike: "👎 Ei meeldi", change: "✏️ Muuda" };
const DEVICES: Record<string, string> = { phone: "telefon", tablet: "tahvel", desktop: "arvuti" };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** A string without control characters, trimmed and cut to `max`; anything else becomes "". */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);
}

export type FeedbackRead =
  | { ok: false; error: "json" | "size" | "empty" }
  | { ok: true; robot: true }
  | { ok: true; robot: false; body: Obj };

/** Checks a posted comment: JSON object, not too big, robots (the hidden field) told apart, not empty. */
export function readFeedback(raw: string): FeedbackRead {
  if (raw.length > FEEDBACK_LIMIT_BYTES) return { ok: false, error: "size" };
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { ok: false, error: "json" };
  }
  if (!isObj(body)) return { ok: false, error: "json" };
  if (cleanText(body.website, 200)) return { ok: true, robot: true };
  if (!cleanText(body.text, 4000) && !(typeof body.mood === "string" && MOODS[body.mood])) return { ok: false, error: "empty" };
  return { ok: true, robot: false, body };
}

/** A link from the comment, kept only when it points at this site. */
function sameSite(link: string, host: string): string {
  try {
    const u = new URL(link);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    return (u.protocol === "https:" || local) && u.host === host ? u.href : "";
  } catch {
    return "";
  }
}

/** The Telegram message for a comment, in Estonian like the button itself. */
export function composeFeedback(b: Obj, host: string): string {
  const opt = isObj(b.option) ? b.option : {};
  const scr = isObj(b.screen) ? b.screen : {};
  const place = isObj(b.place) ? b.place : null;
  const name = cleanText(b.name, 60) || "Keegi";
  const which = [cleanText(opt.letter, 2), cleanText(opt.name, 30)].filter(Boolean).join(" ") || "Ülevaade";
  const width = typeof b.width === "number" && Number.isFinite(b.width) ? Math.round(b.width) : 0;
  const lines = [`💬 ${name}: kommentaar`];
  if (typeof b.mood === "string" && MOODS[b.mood]) lines.push(MOODS[b.mood]);
  const text = cleanText(b.text, 4000);
  if (text) lines.push("", text);
  lines.push("", `Variant: ${which}`);
  const screen = cleanText(scr.title, 80);
  if (screen) lines.push(`Ekraan: ${screen}`);
  if (place) {
    const label = cleanText(place.label, 80);
    lines.push(`Koht: ${label || "märgitud"}`);
    const snippet = cleanText(place.snippet, 140);
    if (snippet && snippet !== label) lines.push(`Tekst seal: ${snippet}`);
  }
  const device = typeof b.device === "string" ? DEVICES[b.device] : undefined;
  lines.push(`Seade: ${device ?? "teadmata"}${width ? `, ${width} px` : ""}`);
  const link = sameSite(cleanText(b.link, 2000), host) || sameSite(cleanText(b.url, 2000), host);
  if (link) lines.push(`${place ? "Näita kohta" : "Leht"}: ${link}`);
  return lines.join("\n").slice(0, 3900);
}
