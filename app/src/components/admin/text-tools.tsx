"use client";

import { useRef } from "react";
import { markFormChanged } from "./form-change";
import styles from "./admin.module.css";

// Text tools above an article's or a legal page's text, on every screen (phone-pass 3.10, beginner pass 16.12). The text is plain: an empty line between paragraphs,
// a line that starts with "## " is a subheading (components/content/parse-body.ts). So the one tool makes the line under the
// cursor a subheading, or plain again; there is no bold or link to give.

const MARK = "## ";

export function HeadingTool({ name }: { name: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const toggle = () => {
    const form = ref.current?.closest("form");
    const ta = [...(form?.querySelectorAll<HTMLTextAreaElement>(`textarea[name^="${name}."]`) ?? [])].find((t) => !t.hidden);
    if (!ta) return;
    const { value, selectionStart } = ta;
    const start = value.lastIndexOf("\n", Math.max(0, selectionStart - 1)) + 1;
    const has = value.startsWith(MARK, start);
    ta.value = has ? value.slice(0, start) + value.slice(start + MARK.length) : value.slice(0, start) + MARK + value.slice(start);
    const caret = Math.max(start, selectionStart + (has ? -MARK.length : MARK.length));
    ta.focus();
    ta.setSelectionRange(caret, caret);
    // the field's own dot and the form's autosave hear of it
    ta.dispatchEvent(new Event("input", { bubbles: true }));
    markFormChanged(ta);
  };
  return (
    <div ref={ref} className={styles.textTools} role="toolbar" aria-label="Teksti tööriistad">
      {/* the text keeps its cursor: the tap does not take the focus */}
      <button type="button" className="sg-btn sg-btn--ghost sg-btn--sm" onPointerDown={(e) => e.preventDefault()} onClick={toggle}>
        Vahepealkiri
      </button>
    </div>
  );
}
