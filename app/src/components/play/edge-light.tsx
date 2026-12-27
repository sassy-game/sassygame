import styles from "./edge-light.module.css";

/**
 * A small light that travels along the edge of a black card (Maria, 27.12: option B). White on black only, so the red
 * deed cards stay the ones that glow. Put it inside a card that is `position: relative` with a 1px border: the light
 * runs on that border. Decoration, nothing to read.
 */
export function EdgeLight() {
  return <span className={styles.edge} aria-hidden="true" />;
}
