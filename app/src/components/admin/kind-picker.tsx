"use client";

import { useState, useTransition } from "react";
import { createDraftPackAction } from "@/app/admin/_actions/packs";
import { KIND_HINT, KIND_LABEL, WORLD_LABEL } from "@/app/admin/packs/labels";
import { OFFERED_KINDS, WORLD_OF_KIND, type PackKind } from "@/domain/game-kinds";
import { Dialog } from "./dialog";
import { Icon } from "./icons";
import styles from "./admin.module.css";

// "+ Uus pakk" (docs/design/admin.md 2.3): choose the kind, and the draft exists at once; its editor opens with the
// title to write. Nothing to fill in before that.

export function KindChoices() {
  const [pending, start] = useTransition();
  const [chosen, setChosen] = useState<PackKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pick = (kind: PackKind) => {
    setChosen(kind);
    setError(null);
    start(async () => {
      try {
        const r = await createDraftPackAction(kind);
        if (r && !r.ok) setError(Object.values(r.errors ?? {})[0] ?? "Ei õnnestunud.");
      } catch (e) {
        // the redirect to the new editor
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
        setError("Ei õnnestunud. Kontrolli ühendust ja proovi uuesti.");
      }
    });
  };
  return (
    <>
      <div className={styles.kinds}>
        {OFFERED_KINDS.map((k) => (
          <button key={k} type="button" disabled={pending} aria-busy={(pending && chosen === k) || undefined} onClick={() => pick(k)}>
            <span className={styles.kindWorld}>{WORLD_LABEL[WORLD_OF_KIND[k]]}</span>
            <b>{KIND_LABEL[k]}</b>
            <span>{KIND_HINT[k]}</span>
          </button>
        ))}
      </div>
      {error ? (
        <p className={styles.fieldError} role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}

/** "+ Uus pakk" in a page head; `look` "bar" is the phone top bar's 44 px "+", "tile" one of the overview's tiles. */
export function NewPackButton({ look = "button" }: { look?: "button" | "bar" | "tile" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {look === "bar" ? (
        <button type="button" className={styles.barPlus} aria-label="Uus pakk" title="Uus pakk" onClick={() => setOpen(true)}>
          <Icon name="plus" size={22} />
        </button>
      ) : look === "tile" ? (
        <button type="button" className={styles.quickTile} onClick={() => setOpen(true)}>
          <Icon name="packs" size={20} />
          Uus pakk
        </button>
      ) : (
        <button type="button" className="sg-btn sg-btn--primary" onClick={() => setOpen(true)}>
          + Uus pakk
        </button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title="Mis pakk see on?">
        <p className={styles.dialogLead}>Tüüp määrab maailma ja kaarditüübid. Pakk tekib mustandina: poes näeb seda alles pärast avaldamist.</p>
        <KindChoices />
      </Dialog>
    </>
  );
}
