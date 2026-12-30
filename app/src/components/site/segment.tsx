import { SiteIcon, type SiteIconName } from "./icons";
import styles from "./segment.module.css";

/** A question in a form with its two answers side by side, one always chosen. `hint`: a line about the chosen one. */
export function Segment<V extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  hint,
}: {
  name: string;
  legend: string;
  options: readonly { value: V; label: string; icon: SiteIconName }[];
  value: V;
  onChange: (value: V) => void;
  hint?: string | null;
}) {
  return (
    <fieldset className={styles.field}>
      <legend>{legend}</legend>
      <div className={styles.seg}>
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>
              <SiteIcon name={o.icon} size={18} />
              {o.label}
            </span>
          </label>
        ))}
      </div>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
    </fieldset>
  );
}
