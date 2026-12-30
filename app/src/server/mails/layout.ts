// The look of every e-mail (canvas page "E-mails", 23.12): black, one red, white type, the site's fonts where the mail
// program loads them (Apple Mail does, Gmail shows its own). A letter is a list of parts; the HTML and the plain text
// are made from the same list, so they always say the same. Everything typed by a person is escaped here.
//
// Mail programs know no CSS variables, masks or grids: tables, inline styles and plain hex colours. The colours are the
// site's tokens (app/globals.css) as they look on black: --text-2 is #c2c2c2, --text-3 #999, --line #242424, the red
// frame #8f2b35.

import type { Locale } from "@/i18n/config";

const C = {
  black: "#000000",
  surface: "#141415",
  text: "#ffffff",
  text2: "#c2c2c2",
  text3: "#999999",
  line: "#242424",
  red: "#c8102e",
  wine: "#3a020c",
  /** The stops of --red-lit, the red lit from inside. */
  redHi: "#e0162f",
  redLow: "#84091e",
  frame: "#8f2b35",
} as const;

const SANS = `Manrope, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`;
/** Titles: Oswald, or the phone's own narrow bold type where the font does not load. */
const TITLE = `Oswald, 'Arial Narrow', HelveticaNeue-CondensedBold, sans-serif-condensed, Arial, sans-serif`;

export type Row = { label: string; value: string; strong?: boolean };
export type Link = { label: string; href: string };
export type Tile = { photo: string; title: string; sub?: string; href?: string };

export type Part =
  /** A photo across the top or between texts; `faded` ones end in black by themselves (public/mail/top). */
  | { is: "picture"; photo: string; href?: string }
  /** One pack as a card, with its title on it unless that is empty. */
  | { is: "card"; photo: string; title: string }
  /** Three packs side by side, the middle one a little higher (the bundle). */
  | { is: "hand"; photos: string[] }
  /** The red gift card: the logo, the amount, what it is. */
  | { is: "gift"; amount: string; label: string }
  | { is: "heading"; text: string }
  /** The old price struck through and the new one. */
  | { is: "price"; old: string; now: string }
  /** Paragraphs split by an empty line. `strong`: a first line in white. */
  | { is: "text"; text: string; strong?: string; big?: boolean }
  | { is: "code"; label?: string; code: string; note?: string; large?: boolean }
  | { is: "button"; label: string; href: string }
  | { is: "rows"; rows: Row[] }
  | { is: "fine"; text: string; link?: Link | Link[] }
  | { is: "tiles"; tiles: Tile[] };

export type Footer = {
  /** Why the person got this letter. */
  why: string;
  company: string;
  questions?: { label: string; email: string };
  /** "18+ only". */
  adults: string;
  stop?: { label: string; href: string };
};

export type LetterView = {
  locale: Locale;
  subject: string;
  /** The line under the subject in the inbox. */
  preheader?: string;
  /** The site's address: where the pictures, the fonts and the logo's link are. */
  site: string;
  parts: Part[];
  footer: Footer;
};

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const linksOf = (p: { link?: Link | Link[] }) => (p.link ? [p.link].flat() : []);
const paragraphs = (s: string) => s.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const withBreaks = (s: string) => esc(s).replace(/\n/g, "<br>");

const row = (html: string, style: string) => `<tr><td align="center" style="${style}">${html}</td></tr>`;
const P = `margin:0;font-family:${SANS};font-size:17px;line-height:1.5;color:${C.text2}`;
const FINE = `margin:0;font-family:${SANS};font-size:14px;line-height:1.5;color:${C.text2}`;
const FOOT = `margin:0 0 10px;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.text3}`;
const SIDE = "padding:16px 26px 0";

function photoCell(photo: string, title: string, width: number, height: number, size: number, sub = ""): string {
  // the photo as the cell's background, so the title on it stays text; a program that shows no backgrounds (old Outlook)
  // shows the title on wine
  return `<td width="${width}" height="${height}" valign="bottom" align="center" background="${esc(photo)}" bgcolor="${C.wine}" style="width:${width}px;height:${height}px;border-radius:20px;border:1px solid ${C.frame};background-color:${C.wine};background-image:url('${esc(photo)}');background-size:cover;background-position:center;padding:0 12px 16px"><span style="font-family:${TITLE};font-weight:600;font-size:${size}px;line-height:1.05;text-transform:uppercase;color:${C.text};word-break:break-word">${esc(title)}</span>${sub ? `<br><span style="font-family:${SANS};font-size:14px;line-height:1.6;color:${C.text2}">${esc(sub)}</span>` : ""}</td>`;
}

const inner = (cells: string) => `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center"><tr>${cells}</tr></table>`;
const linked = (html: string, href?: string) => (href ? `<a href="${esc(href)}" style="color:${C.text};text-decoration:none">${html}</a>` : html);

function partHtml(p: Part, site: string): string {
  switch (p.is) {
    case "picture":
      return row(linked(`<img src="${esc(p.photo)}" width="480" alt="" style="display:block;width:100%;max-width:480px;height:auto;border:0">`, p.href), "padding:0");
    case "card":
      return row(inner(photoCell(p.photo, p.title, 188, 258, 25)), "padding:34px 26px 10px");
    case "hand":
      return row(
        inner(
          p.photos
            .map(
              (src, i) =>
                `<td valign="top" style="padding:${i === 1 ? "0 7px 14px" : "14px 0 0"}"><img src="${esc(src)}" width="94" height="129" alt="" style="display:block;width:94px;height:129px;border-radius:13px;border:1px solid ${C.frame};background-color:${C.wine}"></td>`,
            )
            .join(""),
        ),
        "padding:34px 4px 10px",
      );
    case "gift":
      // a program that knows no gradients shows a plain red card
      return row(
        inner(
          `<td width="300" bgcolor="${C.red}" style="width:300px;border-radius:20px;background-color:${C.red};background-image:radial-gradient(120% 80% at 50% 0%,${C.redHi},${C.red} 38%,${C.redLow} 78%,${C.wine})"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="left" style="padding:18px 18px 0"><img src="${esc(site)}/mail/logo-white.png" width="97" height="15" alt="SASSYGAME" style="display:block;border:0;color:${C.text};font-family:${SANS};font-size:14px"></td></tr><tr><td align="center" height="106" valign="middle" style="height:106px;font-family:${TITLE};font-weight:600;font-size:64px;line-height:1.1;color:${C.text}">${esc(p.amount)}</td></tr><tr><td align="right" style="padding:0 18px 15px;font-family:${SANS};font-size:13px;line-height:1.5;color:${C.text}">${esc(p.label)}</td></tr></table></td>`,
        ),
        "padding:28px 20px 6px",
      );
    case "heading":
      return row(
        `<h1 style="margin:0;font-family:${TITLE};font-weight:600;font-size:42px;line-height:1.05;letter-spacing:0.01em;text-transform:uppercase;color:${C.text};word-break:break-word">${withBreaks(p.text)}</h1>`,
        "padding:20px 26px 0",
      );
    case "price":
      return row(`<p style="${P.replace("17px", "22px")}"><s style="color:${C.text3}">${esc(p.old)}</s>&nbsp; <b style="color:${C.text};font-weight:600">${esc(p.now)}</b></p>`, SIDE);
    case "text": {
      const style = p.big ? P.replace("17px", "19px").replace(C.text2, C.text) : P;
      const first = p.strong ? `<b style="color:${C.text};font-weight:600">${esc(p.strong)}</b><br>` : "";
      const all = paragraphs(p.text);
      return row((all.length ? all : [""]).map((t, i) => `<p style="${style}${i ? ";padding-top:12px" : ""}">${i === 0 ? first : ""}${withBreaks(t)}</p>`).join(""), SIDE);
    }
    case "code": {
      const small = (t: string) => `<p style="${FINE}">${esc(t)}</p>`;
      return row(
        `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" bgcolor="${C.surface}" style="padding:20px 12px;border:1px solid ${C.frame};border-radius:18px;background-color:${C.surface}">${p.label ? small(p.label) : ""}<p style="margin:0;font-family:${SANS};font-weight:600;font-size:${p.large ? 40 : 26}px;line-height:1.35;letter-spacing:${p.large ? "0.14em" : "0.08em"};color:${C.text}">${esc(p.code)}</p>${p.note ? small(p.note) : ""}</td></tr></table>`,
        SIDE,
      );
    }
    case "button":
      return row(
        `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center"><tr><td align="center" bgcolor="${C.red}" style="border-radius:999px;background-color:${C.red}"><a href="${esc(p.href)}" style="display:inline-block;padding:15px 32px;font-family:${SANS};font-size:17px;font-weight:600;line-height:24px;color:${C.text};text-decoration:none;border-radius:999px">${esc(p.label)}</a></td></tr></table>`,
        "padding:20px 26px 4px",
      );
    case "rows": {
      const line = (r: Row) => {
        const size = r.strong ? 18 : 15;
        const base = `padding:11px 0;border-bottom:1px solid ${C.line};font-family:${SANS};font-size:${size}px;line-height:1.4`;
        return `<tr><td align="left" valign="top" style="${base};color:${r.strong ? C.text : C.text2};font-weight:${r.strong ? 600 : 400}">${esc(r.label)}</td><td align="right" valign="top" style="${base};padding-left:16px;color:${C.text};font-weight:600;word-break:break-word">${esc(r.value)}</td></tr>`;
      };
      return row(`<table width="100%" cellspacing="0" cellpadding="0" border="0" style="border-top:1px solid ${C.line}">${p.rows.map(line).join("")}</table>`, "padding:20px 26px 0");
    }
    case "fine":
      return row(
        `<p style="${FINE}">${[p.text ? withBreaks(p.text) : "", ...linksOf(p).map((l) => `<a href="${esc(l.href)}" style="color:${C.text2};word-break:break-word">${esc(l.label)}</a>`)].filter(Boolean).join("<br>")}</p>`,
        SIDE,
      );
    case "tiles": {
      const pairs: Tile[][] = [];
      for (let i = 0; i < p.tiles.length; i += 2) pairs.push(p.tiles.slice(i, i + 2));
      return pairs
        .map((pair) =>
          row(
            inner(
              pair
                .map((t, i) => `<td style="padding:${i ? "0 0 0 12px" : "0"}">${linked(inner(photoCell(t.photo, t.title, 138, 200, 20, t.sub)), t.href)}</td>`)
                .join(""),
            ),
            "padding:16px 20px 0",
          ),
        )
        .join("");
    }
  }
}

const RANGES = {
  latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212",
  "latin-ext": "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0",
  cyrillic: "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116",
} as const;
const fonts = (site: string) =>
  (["Oswald", "Manrope"] as const)
    .flatMap((family) =>
      Object.entries(RANGES).map(
        ([part, range]) =>
          `@font-face{font-family:${family};font-weight:${family === "Oswald" ? "600" : "200 800"};src:url(${esc(site)}/mail/fonts/${family.toLowerCase()}-${part}.woff2) format("woff2");unicode-range:${range}}`,
      ),
    )
    .join("");

/** Blank characters after the preheader, so the inbox does not fill the line with the letter's first words. */
const PAD = "&#847;&zwnj;&nbsp;".repeat(40);

export function letterHtml(v: LetterView): string {
  const f = v.footer;
  const site = esc(v.site);
  const footer = [
    `<p style="${FOOT}">${esc(f.why)}</p>`,
    f.stop ? `<p style="${FOOT}"><a href="${esc(f.stop.href)}" style="display:inline-block;padding:10px 0;font-size:14px;color:${C.text2}">${esc(f.stop.label)}</a></p>` : "",
    `<p style="${FOOT}">${esc(f.company)}${f.questions ? `<br>${esc(f.questions.label)} <a href="mailto:${esc(f.questions.email)}" style="color:${C.text2}">${esc(f.questions.email)}</a>` : ""}</p>`,
    `<p style="${FOOT}">${esc(f.adults)}</p>`,
  ].join("");
  return `<!doctype html><html lang="${v.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(v.subject)}</title><style>${fonts(v.site)}body{margin:0;padding:0;background:${C.black}}a:hover{opacity:.9}</style></head>
<body style="margin:0;padding:0;background-color:${C.black}" bgcolor="${C.black}">
${v.preheader ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;color:${C.black}">${esc(v.preheader)}${PAD}</div>` : ""}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.black}" style="background-color:${C.black}"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px">
<tr><td align="center" style="padding:26px 20px 12px"><a href="${site}" style="text-decoration:none"><img src="${site}/mail/logo.png" width="142" height="22" alt="SASSYGAME" style="display:block;border:0;color:${C.text};font-family:${SANS};font-size:18px"></a></td></tr>
${v.parts.map((p) => partHtml(p, v.site)).join("\n")}
<tr><td align="center" style="padding:32px 0 0"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center" style="padding:22px 26px 28px;border-top:1px solid ${C.line}">${footer}</td></tr></table></td></tr>
</table>
</td></tr></table></body></html>`;
}

function partText(p: Part): string {
  switch (p.is) {
    case "picture":
    case "hand":
      return "";
    case "card":
      return p.title;
    case "gift":
      return `${p.label}: ${p.amount}`;
    case "heading":
      return p.text.toUpperCase();
    case "price":
      return `${p.old} → ${p.now}`;
    case "text":
      return [p.strong, ...paragraphs(p.text)].filter(Boolean).join("\n\n");
    case "code":
      return [p.label, p.code, p.note].filter(Boolean).join("\n");
    case "button":
      return `${p.label}:\n${p.href}`;
    case "rows":
      return p.rows.map((r) => `${r.label}: ${r.value}`).join("\n");
    case "fine":
      return [p.text, ...linksOf(p).map((l) => (l.label === l.href ? l.href : `${l.label}: ${l.href}`))].filter(Boolean).join("\n");
    case "tiles":
      return p.tiles.map((t) => [t.title, t.sub, t.href].filter(Boolean).join(", ")).join("\n");
  }
}

export function letterText(v: LetterView): string {
  const f = v.footer;
  const foot = [f.why, f.stop ? `${f.stop.label}: ${f.stop.href}` : "", [f.company, f.questions ? `${f.questions.label} ${f.questions.email}` : ""].filter(Boolean).join("\n"), f.adults];
  return [...v.parts.map(partText), "--", ...foot].filter(Boolean).join("\n\n");
}

export type Letter = { subject: string; text: string; html: string };
export const makeLetter = (v: LetterView): Letter => ({ subject: v.subject, text: letterText(v), html: letterHtml(v) });
