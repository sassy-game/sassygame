import { Fragment } from "react";
import { parseBody, parseInline, type Span } from "./parse-body";

/**
 * Renders a post or page body (see parse-body.ts) as React elements: text is always text, never HTML.
 * Unstyled on purpose; the page wraps it in its prose styles (prose.module.css).
 */
export function Body({ text, className }: { text: string; className?: string }) {
  const blocks = parseBody(text);
  return (
    <div className={className}>
      {blocks.map((block, i) => {
        switch (block.type) {
          case "heading":
            return <h2 key={i}>{block.text}</h2>;
          case "list":
            return (
              <ul key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Inline line={item} />
                  </li>
                ))}
              </ul>
            );
          case "quote":
            return (
              <blockquote key={i}>
                <p>
                  <Lines lines={block.lines} />
                </p>
              </blockquote>
            );
          default:
            return (
              <p key={i}>
                <Lines lines={block.lines} />
              </p>
            );
        }
      })}
    </div>
  );
}

function Lines({ lines }: { lines: string[] }) {
  return lines.map((line, j) => (
    <Fragment key={j}>
      {j > 0 && <br />}
      <Inline line={line} />
    </Fragment>
  ));
}

function Inline({ line }: { line: string }) {
  return <Spans spans={parseInline(line)} />;
}

function Spans({ spans }: { spans: Span[] }) {
  return spans.map((s, i) => {
    switch (s.type) {
      case "text":
        return <Fragment key={i}>{s.text}</Fragment>;
      case "bold":
        return (
          <strong key={i}>
            <Spans spans={s.spans} />
          </strong>
        );
      case "italic":
        return (
          <em key={i}>
            <Spans spans={s.spans} />
          </em>
        );
      default:
        // a page of this site opens in place; any other address in a new tab, without telling it where the reader came from
        return s.href.startsWith("/") ? (
          <a key={i} href={s.href}>
            {s.text}
          </a>
        ) : (
          <a key={i} href={s.href} target="_blank" rel="noopener noreferrer">
            {s.text}
          </a>
        );
    }
  });
}
