import { TickRow } from "@/components/site/tick-row";
import styles from "./checkout.module.css";

/**
 * The tick the law wants before a digital thing is opened at once: the buyer asks for it and knows the 14-day right to
 * return it ends then. Never ticked for them. The answer is stored on the order and repeated in the purchase letter.
 */
export function NowTick({ checked, onChange, missing, text, error }: { checked: boolean; onChange: (on: boolean) => void; missing: boolean; text: string; error: string }) {
  return (
    <div className={styles.now}>
      <TickRow name="now" checked={checked} onChange={onChange} framed missing={missing} describedBy={missing ? "now-error" : undefined}>
        {text}
      </TickRow>
      {missing && (
        <p id="now-error" className={styles.nowError} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
