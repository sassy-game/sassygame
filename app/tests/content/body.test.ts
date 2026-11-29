import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { Body } from "@/components/content/body";
import { bodySummary, parseBody } from "@/components/content/parse-body";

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

  test("the renderer does not use dangerouslySetInnerHTML", () => {
    for (const file of ["src/components/content/body.tsx", "src/components/content/parse-body.ts"]) {
      expect(readFileSync(file, "utf8")).not.toContain("dangerouslySetInnerHTML");
    }
  });
});
