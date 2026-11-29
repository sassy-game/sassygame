// The text format of journal posts and legal pages (posts.body, pages.body): plain text, paragraphs split by a blank line,
// a line starting with "## " is a heading. Nothing else is markup, so whatever the text holds is shown as text.

export type BodyBlock = { type: "heading"; text: string } | { type: "paragraph"; lines: string[] };

/** "## Title" (lines are trimmed first, so a bare "##" is an empty heading and is dropped). "##x" and "### x" are text. */
const HEADING = /^##(?:[ \t]+(.*))?$/;

/** Splits a body into headings and paragraphs. Single line breaks inside a paragraph are kept as lines. */
export function parseBody(text: string | null | undefined): BodyBlock[] {
  if (!text) return [];
  const blocks: BodyBlock[] = [];
  let lines: string[] = [];

  const flush = () => {
    if (lines.length) blocks.push({ type: "paragraph", lines });
    lines = [];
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
    lines.push(line);
  }
  flush();
  return blocks;
}

/** The text without markup, for descriptions: the first paragraph, cut at `max` characters on a word boundary. */
export function bodySummary(text: string | null | undefined, max = 160): string {
  const first = parseBody(text).find((b) => b.type === "paragraph");
  if (!first || first.type !== "paragraph") return "";
  const plain = first.lines.join(" ");
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}
