// The text format of journal posts and legal pages (posts.body, pages.body): plain text that reads well as it is.
// Blocks: paragraphs split by a blank line; a line starting with "## " is a heading; lines starting with "- " (or "• ")
// are a list; lines starting with "> " are a quote. Inside a line: **bold**, *italic* and [words](address) links.
// Nothing else is markup, and nothing is ever HTML: whatever else the text holds is shown as text (body.tsx).
// The admin's text tools write these marks for the owner (components/admin/text-tools.tsx).

export type Span =
  | { type: "text"; text: string }
  | { type: "bold"; spans: Span[] }
  | { type: "italic"; spans: Span[] }
  | { type: "link"; href: string; text: string };

export type BodyBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; lines: string[] }
  | { type: "list"; items: string[] }
  | { type: "quote"; lines: string[] };

/** "## Title" (lines are trimmed first, so a bare "##" is an empty heading and is dropped). "##x" and "### x" are text. */
const HEADING = /^##(?:[ \t]+(.*))?$/;
/** "- words" or "• words"; a bare "-" is an empty item and is dropped. "-word" is text. */
const ITEM = /^[-•](?:[ \t]+(.*))?$/;
const QUOTE = /^>[ \t]?(.*)$/;

/** Splits a body into blocks. Single line breaks inside a paragraph or a quote are kept as lines. */
export function parseBody(text: string | null | undefined): BodyBlock[] {
  if (!text) return [];
  const blocks: BodyBlock[] = [];
  // the block being filled: lines of a paragraph or a quote, items of a list
  const cur: { type: "paragraph" | "quote" | "list" | null; lines: string[] } = { type: null, lines: [] };

  const flush = () => {
    if (cur.type && cur.lines.length) blocks.push(cur.type === "list" ? { type: "list", items: cur.lines } : { type: cur.type, lines: cur.lines });
    cur.type = null;
    cur.lines = [];
  };
  const add = (type: "paragraph" | "quote" | "list", words: string) => {
    if (cur.type !== type) flush();
    cur.type = type;
    if (words) cur.lines.push(words);
  };

  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) {
      flush();
      const title = (heading[1] ?? "").trim();
      if (title) blocks.push({ type: "heading", text: title });
      continue;
    }
    const item = ITEM.exec(line);
    const quote = item ? null : QUOTE.exec(line);
    if (item) add("list", (item[1] ?? "").trim());
    else if (quote) add("quote", quote[1].trim());
    else add("paragraph", line);
  }
  flush();
  return blocks;
}

/** A link goes only to a web page, an e-mail address or a page of this site, never to a script. */
const ADDRESS = /^(?:https?:\/\/[^\s()<>]+|mailto:[^\s()<>]+|\/(?!\/)[^\s()<>]*)$/;
/** Whether `href` may be a link's address (the admin's link tool asks before it writes one). */
export const isLinkAddress = (href: string) => ADDRESS.test(href);

/** **bold**, *italic* (no space just inside the stars, so "5 * 3" stays text) and [words](address). Bold ends at the last
 * of three stars, so "**bold *and italic***" closes both. */
const INLINE = /\*\*(?=\S)(.*?\S)\*\*(?!\*)|\*(?=[^\s*])([^*]*?[^\s*])\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** The marks inside one line, as spans. A link whose address is not allowed stays text. */
export function parseInline(line: string): Span[] {
  const spans: Span[] = [];
  const text = (t: string) => {
    if (!t) return;
    const last = spans.at(-1);
    if (last?.type === "text") last.text += t;
    else spans.push({ type: "text", text: t });
  };
  let at = 0;
  for (const m of line.matchAll(INLINE)) {
    const [whole, bold, italic, words, href] = m;
    text(line.slice(at, m.index));
    at = m.index + whole.length;
    if (bold !== undefined) spans.push({ type: "bold", spans: parseInline(bold) });
    else if (italic !== undefined) spans.push({ type: "italic", spans: parseInline(italic) });
    else if (ADDRESS.test(href)) spans.push({ type: "link", href, text: words.trim() || href });
    else text(whole);
  }
  text(line.slice(at));
  return spans;
}

/** The words of a line without its marks. */
export function plainLine(line: string): string {
  const words = (spans: Span[]): string => spans.map((s) => (s.type === "text" ? s.text : s.type === "link" ? s.text : words(s.spans))).join("");
  return words(parseInline(line));
}

/** The text without markup, for descriptions: the first paragraph, cut at `max` characters on a word boundary. */
export function bodySummary(text: string | null | undefined, max = 160): string {
  const first = parseBody(text).find((b) => b.type === "paragraph");
  if (!first || first.type !== "paragraph") return "";
  const plain = first.lines.map(plainLine).join(" ");
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}
