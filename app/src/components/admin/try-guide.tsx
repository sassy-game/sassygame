import type { TryState } from "@/domain/play/tried";
import { Icon } from "./icons";
import { TryLink } from "./try-link";
import styles from "./admin.module.css";

// The next step of a pack that is not live yet (docs/design/admin-f.md, 7): try it through as a buyer, then publish.
// It says whether the pack was tried and whether it changed since; the publish dialog asks again with fresh facts.

export function TryGuide({ state, at, href }: { state: TryState; at: string | null; href: string }) {
  const ok = state === "ok";
  return (
    <section className={styles.tryGuide} data-tone={ok ? "ok" : undefined} aria-label="Proovi enne avaldamist">
      <p className={styles.tryGuideText}>
        {ok ? (
          <b>
            <Icon name="check" size={16} /> Läbi proovitud {at}
          </b>
        ) : (
          <b>{state === "changed" ? "Muutsid pakki pärast proovimist" : "Proovi enne avaldamist läbi"}</b>
        )}
        <span>
          {ok
            ? "Kui kõik oli korras, vajuta „Avalda“."
            : state === "changed"
              ? `Viimati proovitud ${at}. Mängi see uuesti läbi, et näha, kas kõik on korras.`
              : "Mängi pakk algusest lõpuni, nagu ostja seda näeb. Seda näed ainult sina: poes seda veel pole."}
        </span>
      </p>
      <TryLink href={href} className={`sg-btn ${ok ? "sg-btn--ghost" : "sg-btn--primary"}`}>
        {ok ? "Proovi uuesti" : "Proovi läbi"}
      </TryLink>
    </section>
  );
}
