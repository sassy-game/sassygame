"use client";

import { useEffect, useRef, useState } from "react";
import { isLinkAddress } from "@/components/content/parse-body";
import { markFormChanged } from "./form-change";
import { Icon, type IconName } from "./icons";
import styles from "./admin.module.css";

// Text tools above an article's or a legal page's text, on every screen (phone-pass 3.10, beginner pass 16.12, 17.12).
// The text stays plain (components/content/parse-body.ts): the tools write its few marks for the owner, so she never has
// to know them, and the preview beside the text shows what the reader will see. Each tap keeps the browser's undo.
// The buttons are the icons every text editor uses (17.12, Dim); each keeps its name for a screen reader and a mouse's
// tip, and a tap shows the name at the end of the bar for a moment, so the icons are learnt by using them.

const LINE_MARKS = ["## ", "- ", "• ", "> "];

type Area = HTMLTextAreaElement;
type Field = HTMLTextAreaElement | HTMLInputElement;

/** Replaces value[start, end) with `text`, selects [selStart, selEnd), and lets the field and the form hear of it. */
export function replace(ta: Field, start: number, end: number, text: string, selStart: number, selEnd: number) {
  ta.focus();
  ta.setSelectionRange(start, end);
  // insertText keeps the browser's undo; where it is missing, set the text by hand (no undo, same result)
  const done = typeof document.execCommand === "function" && document.execCommand("insertText", false, text);
  if (!done || ta.value.slice(start, start + text.length) !== text) {
    ta.setRangeText(text, start, end, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }
  ta.setSelectionRange(selStart, selEnd);
  markFormChanged(ta);
}

/** The lines the selection touches: [start of the first, end of the last). */
function lineSpan(ta: Area): [number, number] {
  const { value, selectionStart, selectionEnd } = ta;
  const start = value.lastIndexOf("\n", Math.max(0, selectionStart - 1)) + 1;
  const endBreak = value.indexOf("\n", selectionEnd > selectionStart && value[selectionEnd - 1] === "\n" ? selectionEnd - 1 : selectionEnd);
  return [start, endBreak === -1 ? value.length : endBreak];
}

/** Makes every touched line start with `mark` (a heading, a list item, a quote), or plain again if all of them already do. */
function toggleLines(ta: Area, mark: string) {
  const [start, end] = lineSpan(ta);
  const lines = ta.value.slice(start, end).split("\n");
  const all = lines.every((l) => !l.trim() || l.startsWith(mark));
  const next = lines
    .map((l) => {
      if (!l.trim()) return l;
      const bare = LINE_MARKS.reduce((s, m) => (s.startsWith(m) ? s.slice(m.length) : s), l);
      return all ? bare : mark + bare;
    })
    .join("\n");
  replace(ta, start, end, next, start + next.length, start + next.length);
}

/** Wraps the selection (or the word at the cursor) in `mark`, or unwraps it when it already is. */
function toggleWrap(ta: Area, mark: string) {
  const { value } = ta;
  let { selectionStart: s, selectionEnd: e } = ta;
  if (s === e) {
    // the word at the cursor
    while (s > 0 && /\S/.test(value[s - 1])) s--;
    while (e < value.length && /\S/.test(value[e])) e++;
    // without the punctuation around it: "Valguse," gives **Valguse**,
    while (s < e && /[("«„“'‘]/.test(value[s])) s++;
    while (e > s && /[.,;:!?…)"»“”'’]/.test(value[e - 1])) e--;
  }
  // the marks hug the words: leave the spaces around the selection outside
  while (s < e && /\s/.test(value[s])) s++;
  while (e > s && /\s/.test(value[e - 1])) e--;
  const n = mark.length;
  if (s === e) {
    replace(ta, s, e, mark + mark, s + n, s + n);
    return;
  }
  const inside = value.slice(s, e);
  if (inside.startsWith(mark) && inside.endsWith(mark) && inside.length >= 2 * n + 1) {
    const bare = inside.slice(n, -n);
    replace(ta, s, e, bare, s, s + bare.length);
  } else if (value.slice(s - n, s) === mark && value.slice(e, e + n) === mark) {
    replace(ta, s - n, e + n, inside, s - n, e - n);
  } else {
    replace(ta, s, e, mark + inside + mark, s + n, e + n);
  }
}

/** What she typed as an address, made whole: "sassygame.eu" is "https://sassygame.eu". Null if it cannot be a link. */
function address(typed: string): string | null {
  const t = typed.trim();
  if (!t || /\s/.test(t)) return null;
  const full = /^(https?:\/\/|mailto:|\/)/i.test(t) ? t.replace(/^(https?|mailto)/i, (m) => m.toLowerCase()) : t.includes("@") ? `mailto:${t}` : `https://${t}`;
  return isLinkAddress(full) ? full : null;
}

type Tool = "heading" | "bold" | "italic" | "list" | "quote" | "link";
/** In groups, like a text editor's bar: the line's kind, the words' look, whole lines, a link. */
const GROUPS: [Tool, string][][] = [
  [["heading", "Vahepealkiri"]],
  [["bold", "Paks kiri"], ["italic", "Kaldkiri"]],
  [["list", "Loend"], ["quote", "Tsitaat"]],
  [["link", "Link"]],
];
const NAME = Object.fromEntries(GROUPS.flat()) as Record<Tool, string>;

export function TextTools({ name }: { name: string }) {
  const ref = useRef<HTMLDivElement>(null);
  // the link form: the selection it will wrap, kept while the address field has the focus
  const [link, setLink] = useState<{ start: number; end: number } | null>(null);
  const [href, setHref] = useState("");
  const [error, setError] = useState(false);
  // the name of the tool just tapped, shown at the end of the bar for a moment (a new object each tap restarts it)
  const [said, setSaid] = useState<{ tool: Tool } | null>(null);
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), 2200);
    return () => clearTimeout(t);
  }, [said]);

  const field = (): Area | undefined => {
    const form = ref.current?.closest("form");
    return [...(form?.querySelectorAll<Area>(`textarea[name^="${name}."]`) ?? [])].find((t) => !t.hidden);
  };
  const act = (tool: Tool) => {
    const ta = field();
    if (!ta) return;
    setSaid({ tool });
    if (tool === "link") {
      setLink({ start: ta.selectionStart, end: ta.selectionEnd });
      setHref("");
      setError(false);
    } else if (tool === "bold") toggleWrap(ta, "**");
    else if (tool === "italic") toggleWrap(ta, "*");
    else toggleLines(ta, tool === "heading" ? "## " : tool === "list" ? "- " : "> ");
  };
  const addLink = () => {
    const ta = field();
    const full = address(href);
    if (!ta || !link) return;
    if (!full) {
      setError(true);
      return;
    }
    const words = ta.value.slice(link.start, link.end).trim() || full.replace(/^(https?:\/\/|mailto:)/, "").replace(/\/$/, "");
    const text = `[${words.replace(/[[\]]/g, "")}](${full})`;
    replace(ta, link.start, link.end, text, link.start + text.length, link.start + text.length);
    setLink(null);
  };

  return (
    <div ref={ref} className={styles.textTools}>
      <div className={styles.textBar} role="toolbar" aria-label="Teksti tööriistad">
        {GROUPS.map((group, g) => (
          <span key={g} className={styles.textGroup}>
            {group.map(([tool, label]) => (
              // a tap on a tool keeps the text's cursor and selection: it does not take the focus
              <button
                key={tool}
                type="button"
                className={styles.textTool}
                aria-label={label}
                title={label}
                aria-expanded={tool === "link" ? !!link : undefined}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => act(tool)}
              >
                <Icon name={tool as IconName} size={tool === "bold" || tool === "italic" ? 17 : 19} />
              </button>
            ))}
          </span>
        ))}
      </div>
      <span className={styles.textSaid} role="status">
        {said ? NAME[said.tool] : ""}
      </span>
      {link ? (
        <div className={styles.linkTool} data-autosave="off">
          {/* no name: the address is not a field of the form, only what the link button writes into the text */}
          <input
            className="sg-input"
            type="text"
            inputMode="url"
            autoFocus
            aria-label="Lingi aadress"
            placeholder="Aadress, nt sassygame.eu"
            value={href}
            aria-invalid={error || undefined}
            onChange={(e) => {
              setHref(e.target.value);
              setError(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addLink();
              } else if (e.key === "Escape") setLink(null);
            }}
          />
          <button type="button" className="sg-btn sg-btn--sm" onClick={addLink}>
            Lisa link
          </button>
          <button type="button" className="sg-btn sg-btn--ghost sg-btn--sm" onClick={() => setLink(null)}>
            Loobu
          </button>
          <span className={styles.linkToolHint} data-error={error || undefined}>
            {error ? "See ei ole veebiaadress. Kirjuta näiteks sassygame.eu või /et/packs." : "Lingiks saab valitud tekst."}
          </span>
        </div>
      ) : null}
    </div>
  );
}
