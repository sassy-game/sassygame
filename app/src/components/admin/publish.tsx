"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { packChecksAction, setPackStatusAction } from "@/app/admin/_actions/packs";
import type { ContentStatus, PublishChecks } from "@/domain/admin/publish";
import { Dialog } from "./dialog";
import { Icon } from "./icons";
import { useSaveHub } from "./save-hub";
import styles from "./admin.module.css";

// The one status button of a pack (docs/design/admin.md 6.3, 8): "Avalda" for a draft, "Peida poest" for a published
// pack, "Avalda uuesti" for an archived one. Publishing shows what was checked first; hiding asks who keeps the pack.

export function PackStatusButton({ packId, status }: { packId: string; status: ContentStatus }) {
  const [open, setOpen] = useState(false);
  const label = status === "draft" ? "Avalda" : status === "published" ? "Peida poest" : "Avalda uuesti";
  return (
    <>
      <button type="button" className={`sg-btn ${status === "published" ? "sg-btn--ghost" : "sg-btn--primary"}`} onClick={() => setOpen(true)}>
        {label}
      </button>
      {status === "published" ? (
        <UnpublishDialog packId={packId} open={open} onClose={() => setOpen(false)} />
      ) : (
        <PublishDialog packId={packId} open={open} onClose={() => setOpen(false)} again={status === "archived"} />
      )}
    </>
  );
}

function useStatusChange(packId: string, onDone: () => void) {
  const router = useRouter();
  const hub = useSaveHub();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const change = (status: ContentStatus) =>
    start(async () => {
      setError(null);
      hub?.flushAll(); // the last typed change goes first
      try {
        const r = await setPackStatusAction(packId, status);
        if (!r.ok) return setError(r.errors?._ ?? Object.values(r.errors ?? {})[0] ?? "Ei õnnestunud.");
        onDone();
        router.refresh();
      } catch {
        setError("Ei õnnestunud. Kontrolli ühendust ja proovi uuesti.");
      }
    });
  return { pending, error, change };
}

function PublishDialog({ packId, open, onClose, again }: { packId: string; open: boolean; onClose: () => void; again: boolean }) {
  const [checks, setChecks] = useState<PublishChecks | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { pending, error, change } = useStatusChange(packId, onClose);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setChecks(null);
      setLoadError(null);
    }
  }
  // the checks are read fresh each time the dialog opens (after a moment, so a change just typed is saved first)
  useEffect(() => {
    if (!open) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await packChecksAction(packId).catch(() => null);
      if (!live) return;
      if (r?.ok) setChecks(r.value);
      else setLoadError("Kontrolli ei õnnestunud teha. Proovi uuesti.");
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open, packId]);
  const ready = !!checks && checks.must.every((m) => m.ok);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={again ? "Avalda pakk uuesti" : "Avalda pakk"}
      actions={
        <>
          <button type="button" className="sg-btn sg-btn--ghost" onClick={onClose}>
            Loobu
          </button>
          <button type="button" className="sg-btn sg-btn--primary" disabled={!ready || pending} aria-busy={pending || undefined} onClick={() => change("published")}>
            Avalda
          </button>
        </>
      }
    >
      <p className={styles.dialogLead}>Avaldatud pakk on poes kõigile näha ja seda saab osta.</p>
      {!checks && !loadError ? <p className={styles.hint}>Kontrollin…</p> : null}
      {loadError ? <p className={styles.fieldError}>{loadError}</p> : null}
      {checks ? (
        <>
          <ul className={styles.checks}>
            {checks.must.map((m) => (
              <li key={m.text} data-ok={m.ok || undefined}>
                <Icon name={m.ok ? "check" : "x"} size={16} />
                {m.text}
              </li>
            ))}
          </ul>
          {checks.warn.length ? (
            <ul className={styles.checks} data-warn>
              {checks.warn.map((w) => (
                <li key={w}>
                  <Icon name="alert" size={16} />
                  {w}
                </li>
              ))}
            </ul>
          ) : null}
          {!ready ? <p className={styles.hint}>Paranda punasega märgitud read, siis saad avaldada.</p> : null}
        </>
      ) : null}
      {error ? (
        <p className={styles.fieldError} role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}

function UnpublishDialog({ packId, open, onClose }: { packId: string; open: boolean; onClose: () => void }) {
  const { pending, error, change } = useStatusChange(packId, onClose);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Peida pakk poest"
      actions={
        <button type="button" className="sg-btn sg-btn--ghost" onClick={onClose}>
          Loobu
        </button>
      }
    >
      <p className={styles.dialogLead}>Kes pakki edasi näeb?</p>
      <div className={styles.choices}>
        <button type="button" disabled={pending} onClick={() => change("archived")}>
          <b>Arhiveeri</b>
          <span>Poes peidus. Kes on paki juba ostnud, mängib seda edasi.</span>
        </button>
        <button type="button" disabled={pending} onClick={() => change("draft")}>
          <b>Tee mustandiks</b>
          <span>Peidus kõigi eest, ka ostnute eest. Sobib, kui pakk pole veel valmis.</span>
        </button>
      </div>
      {error ? (
        <p className={styles.fieldError} role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
