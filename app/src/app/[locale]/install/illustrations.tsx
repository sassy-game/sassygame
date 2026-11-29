import { S_PATH } from "@/components/brand/logo";
import styles from "./install.module.css";

// Small phone drawings for the install steps. No words inside, so one drawing serves every language.

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <svg className={styles.phone} viewBox="0 0 120 200" aria-hidden="true" focusable="false">
      <rect className={styles.frame} x="4" y="4" width="112" height="192" rx="18" />
      <rect className={styles.screen} x="10" y="12" width="100" height="176" rx="12" />
      {children}
    </svg>
  );
}

/** Lines of a page, so the screen reads as a website. */
function PageLines({ top = 26 }: { top?: number }) {
  return (
    <g className={styles.ink}>
      <rect x="20" y={top} width="56" height="7" rx="3.5" />
      <rect x="20" y={top + 16} width="80" height="4" rx="2" />
      <rect x="20" y={top + 26} width="72" height="4" rx="2" />
      <rect x="20" y={top + 36} width="78" height="4" rx="2" />
      <rect x="20" y={top + 54} width="80" height="40" rx="6" />
    </g>
  );
}

/** The app's icon: a crimson tile with the flame S. */
function AppIcon({ x, y, size = 20 }: { x: number; y: number; size?: number }) {
  const s = (size * 0.62) / 140;
  return (
    <g>
      <rect className={styles.appIcon} x={x} y={y} width={size} height={size} rx={size * 0.26} />
      <path className={styles.appMark} d={S_PATH} transform={`translate(${x + (size - 104 * s) / 2} ${y + size * 0.19}) scale(${s})`} />
    </g>
  );
}

const ShareGlyph = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M-4 -1h-2v9h12v-9h-2M0 -7v10M-3 -4l3-3 3 3" />
  </g>
);

export function IosShare() {
  return (
    <Phone>
      <PageLines />
      <rect className={styles.soft} x="10" y="160" width="100" height="28" />
      <g className={styles.inkStroke} fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M23 170l-4 4 4 4M35 170l4 4-4 4" />
        <path d="M80 169h6v10h-6zM96 168h7v8h-7z" />
      </g>
      <circle className={styles.hi} cx="60" cy="174" r="11" />
      <g className={styles.onHi}>
        <ShareGlyph x={60} y={175} />
      </g>
    </Phone>
  );
}

export function IosAdd() {
  return (
    <Phone>
      <PageLines />
      <rect className={styles.dim} x="10" y="12" width="100" height="176" rx="12" />
      <path className={styles.sheet} d="M10 76a12 12 0 0 1 12-12h76a12 12 0 0 1 12 12v100a12 12 0 0 1-12 12H22a12 12 0 0 1-12-12z" />
      <g className={styles.ink}>
        <rect x="20" y="76" width="16" height="16" rx="4" />
        <rect x="42" y="76" width="16" height="16" rx="4" />
        <rect x="64" y="76" width="16" height="16" rx="4" />
        <rect x="86" y="76" width="16" height="16" rx="4" />
        <rect x="20" y="104" width="80" height="14" rx="5" />
        <rect x="20" y="152" width="80" height="14" rx="5" />
      </g>
      <rect className={styles.hiRow} x="18" y="126" width="84" height="18" rx="6" />
      <rect className={styles.hiInk} x="26" y="133" width="44" height="4" rx="2" />
      <g className={styles.hiStroke} fill="none" strokeWidth="1.5" strokeLinecap="round">
        <rect x="84" y="129" width="12" height="12" rx="3" />
        <path d="M90 132v6M87 135h6" />
      </g>
    </Phone>
  );
}

export function IosDone() {
  const tiles: [number, number][] = [];
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) tiles.push([20 + col * 22, 28 + row * 28]);
  return (
    <Phone>
      <g className={styles.ink}>
        {tiles.slice(0, 13).map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="16" height="16" rx="4.5" />
        ))}
      </g>
      <circle className={styles.ring} cx={20 + 1 * 22 + 8} cy={28 + 3 * 28 + 8} r="14" />
      <AppIcon x={20 + 1 * 22 - 2} y={28 + 3 * 28 - 2} />
      <rect className={styles.soft} x="18" y="160" width="84" height="22" rx="10" />
    </Phone>
  );
}

export function AndroidMenu() {
  return (
    <Phone>
      <rect className={styles.soft} x="10" y="12" width="100" height="26" rx="12" />
      <rect className={styles.ink} x="18" y="19" width="66" height="12" rx="6" />
      <circle className={styles.hi} cx="98" cy="25" r="9" />
      <g className={styles.onHiFill}>
        <circle cx="98" cy="20.5" r="1.5" />
        <circle cx="98" cy="25" r="1.5" />
        <circle cx="98" cy="29.5" r="1.5" />
      </g>
      <PageLines top={50} />
    </Phone>
  );
}

export function AndroidAdd() {
  return (
    <Phone>
      <rect className={styles.soft} x="10" y="12" width="100" height="26" rx="12" />
      <PageLines top={50} />
      <rect className={styles.sheet} x="44" y="20" width="62" height="104" rx="8" />
      <g className={styles.ink}>
        <rect x="52" y="30" width="46" height="5" rx="2.5" />
        <rect x="52" y="45" width="40" height="5" rx="2.5" />
        <rect x="52" y="60" width="44" height="5" rx="2.5" />
        <rect x="52" y="105" width="38" height="5" rx="2.5" />
      </g>
      <rect className={styles.hiRow} x="48" y="74" width="54" height="20" rx="6" />
      <g className={styles.hiStroke} fill="none" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="53" y="79" width="8" height="10" rx="2" />
        <path d="M57 81v5M55 84l2 2 2-2" />
      </g>
      <rect className={styles.hiInk} x="65" y="82" width="30" height="4" rx="2" />
    </Phone>
  );
}

export function AndroidDone() {
  return (
    <Phone>
      <PageLines top={26} />
      <rect className={styles.dim} x="10" y="12" width="100" height="176" rx="12" />
      <rect className={styles.sheet} x="18" y="68" width="84" height="74" rx="12" />
      <AppIcon x={50} y={78} />
      <g className={styles.ink}>
        <rect x="34" y="106" width="52" height="5" rx="2.5" />
      </g>
      <rect className={styles.soft} x="28" y="120" width="28" height="13" rx="6.5" />
      <rect className={styles.hi} x="62" y="120" width="32" height="13" rx="6.5" />
    </Phone>
  );
}
