import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Body } from "@/components/content/body";
import { bodySummary, parseBody, parseInline, plainLine } from "@/components/content/parse-body";

const html = (text: string) => renderToStaticMarkup(createElement(Body, { text }));

describe("body parser", () => {
  test("blank lines split paragraphs; single line breaks stay inside a paragraph", () => {
    expect(parseBody("One.\nStill one.\n\nTwo.\n\n\n\nThree.")).toEqual([
      { type: "paragraph", lines: ["One.", "Still one."] },
      { type: "paragraph", lines: ["Two."] },
      { type: "paragraph", lines: ["Three."] },
    ]);
  });

  test('"## " lines are headings, also without a blank line around them', () => {
    expect(parseBody("Intro.\n\n## Curiosity is closeness\n\nText.\n## Next\nMore text.")).toEqual([
      { type: "paragraph", lines: ["Intro."] },
      { type: "heading", text: "Curiosity is closeness" },
      { type: "paragraph", lines: ["Text."] },
      { type: "heading", text: "Next" },
      { type: "paragraph", lines: ["More text."] },
    ]);
  });

  test("only '## ' makes a heading: '##x', '### x' and '# x' stay text; empty headings vanish", () => {
    expect(parseBody("##x\n\n### three\n\n# one\n\n##   \n\nEnd")).toEqual([
      { type: "paragraph", lines: ["##x"] },
      { type: "paragraph", lines: ["### three"] },
      { type: "paragraph", lines: ["# one"] },
      { type: "paragraph", lines: ["End"] },
    ]);
  });

  test("Windows and old Mac line endings, surrounding whitespace and empty input", () => {
    expect(parseBody("  A  \r\n\r\n## B\r\rC")).toEqual([
      { type: "paragraph", lines: ["A"] },
      { type: "heading", text: "B" },
      { type: "paragraph", lines: ["C"] },
    ]);
    expect(parseBody("")).toEqual([]);
    expect(parseBody(null)).toEqual([]);
    expect(parseBody(" \n\n \t ")).toEqual([]);
  });

  test('"- " lines are a list, "> " lines a quote; each ends at a blank line or another kind of line', () => {
    expect(parseBody("Before.\n- one\n• two\n-  \n\n> Said once.\n> And again.\nAfter.\n- 3-4 times")).toEqual([
      { type: "paragraph", lines: ["Before."] },
      { type: "list", items: ["one", "two"] },
      { type: "quote", lines: ["Said once.", "And again."] },
      { type: "paragraph", lines: ["After."] },
      { type: "list", items: ["3-4 times"] },
    ]);
    expect(parseBody("-no space\n\n>also text?")).toEqual([
      { type: "paragraph", lines: ["-no space"] },
      { type: "quote", lines: ["also text?"] },
    ]);
  });

  test("inside a line: **bold**, *italic* and links; stars with spaces around them stay text", () => {
    expect(parseInline("A **bold *and italic*** word")).toEqual([
      { type: "text", text: "A " },
      { type: "bold", spans: [{ type: "text", text: "bold " }, { type: "italic", spans: [{ type: "text", text: "and italic" }] }] },
      { type: "text", text: " word" },
    ]);
    expect(parseInline("5 * 3 * 2 and ** nothing **")).toEqual([{ type: "text", text: "5 * 3 * 2 and ** nothing **" }]);
    expect(parseInline("See [our packs](/en/packs) or [mail](mailto:a@b.ee) or [web](https://sassygame.eu/x?y=1).")).toEqual([
      { type: "text", text: "See " },
      { type: "link", href: "/en/packs", text: "our packs" },
      { type: "text", text: " or " },
      { type: "link", href: "mailto:a@b.ee", text: "mail" },
      { type: "text", text: " or " },
      { type: "link", href: "https://sassygame.eu/x?y=1", text: "web" },
      { type: "text", text: "." },
    ]);
  });

  test("a link to a script, another site without https or //host stays text", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "www.example.com", "JAVASCRIPT:alert(1)"]) {
      expect(parseInline(`[x](${bad})`)).toEqual([{ type: "text", text: `[x](${bad})` }]);
    }
  });

  test("plain words of a line drop the marks", () => {
    expect(plainLine("**Slowly**, *together*: [read more](/et/journal)")).toBe("Slowly, together: read more");
  });

  test("summary: the first paragraph, cut on a word", () => {
    expect(bodySummary("## Title\n\nShort first.\n\nSecond.")).toBe("Short first.");
    const long = bodySummary(`${"word ".repeat(60)}\n\nNext`, 40);
    expect(long.length).toBeLessThanOrEqual(40);
    expect(long.endsWith("word…")).toBe(true);
    expect(bodySummary("## Only a heading")).toBe("");
  });
});

describe("body renderer", () => {
  test("renders headings and paragraphs with line breaks", () => {
    expect(html("Hello\nthere\n\n## Part two\n\nEnd")).toBe("<div><p>Hello<br/>there</p><h2>Part two</h2><p>End</p></div>");
  });

  test("HTML in the text is shown as text, never parsed", () => {
    const out = html('<script>alert(1)</script>\n\n## <img src=x onerror="alert(2)">\n\n<a href="javascript:alert(3)">x</a> & <b>bold</b>');
    expect(out).not.toMatch(/<script|<img|<a |<b>/);
    expect(out).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(out).toContain("<h2>&lt;img src=x onerror=&quot;alert(2)&quot;&gt;</h2>");
    expect(out).toContain("&amp; &lt;b&gt;bold&lt;/b&gt;");
  });

  test("lists, quotes, bold, italic and links become their own elements; other links open in a new tab", () => {
    expect(html("- **one**\n- *two*\n\n> Quote\n\n[Packs](/en/packs) and [web](https://example.com)")).toBe(
      '<div><ul><li><strong>one</strong></li><li><em>two</em></li></ul><blockquote><p>Quote</p></blockquote>' +
        '<p><a href="/en/packs">Packs</a> and <a href="https://example.com" target="_blank" rel="noopener noreferrer">web</a></p></div>',
    );
  });

  test("HTML inside the marks is still text", () => {
    const out = html('**<img src=x onerror="alert(1)">** [<b>x</b>](https://example.com)');
    expect(out).not.toMatch(/<img|<b>/);
    expect(out).toContain("<strong>&lt;img");
  });

  test("the renderer does not use dangerouslySetInnerHTML", () => {
    for (const file of ["src/components/content/body.tsx", "src/components/content/parse-body.ts"]) {
      expect(readFileSync(file, "utf8")).not.toContain("dangerouslySetInnerHTML");
    }
  });
});
