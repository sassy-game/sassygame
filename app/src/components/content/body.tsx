import { Fragment } from "react";
import { parseBody } from "./parse-body";

/**
 * Renders a post or page body (see parse-body.ts) as React elements: text is always text, never HTML.
 * Unstyled on purpose; the page wraps it in its prose styles (prose.module.css).
 */
export function Body({ text, className }: { text: string; className?: string }) {
  const blocks = parseBody(text);
  return (
    <div className={className}>
      {blocks.map((block, i) =>
        block.type === "heading" ? (
          <h2 key={i}>{block.text}</h2>
        ) : (
          <p key={i}>
            {block.lines.map((line, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {line}
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
