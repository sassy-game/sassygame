"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import type { ContentStatus, PublishChecks } from "@/domain/admin/publish";
import type { QuietResult } from "@/app/admin/_lib/action";
import type { ActionResult } from "./action-result";
import { Dialog } from "./dialog";
import { Icon } from "./icons";
import { useSaveHub } from "./save-hub";
import { TryLink } from "./try-link";
import styles from "./admin.module.css";

// The one status button of a pack or an article (docs/design/admin.md 6.3, 6.6, 8): "Avalda" for a draft, "Peida poest"
// (a pack) or "Peida" (an article) when published, "Avalda uuesti" when archived. Publishing shows what was checked
// first; hiding a pack asks who keeps it.

export type Checks = () => Promise<QuietResult<PublishChecks>>;
export type SetStatus = (status: ContentStatus) => Promise<ActionResult>;

const WORDS = {
  pack: { hide: "Peida poest", lead: "Avaldatud pakk on poes kõigile näha ja seda saab osta.", title: "Avalda pakk", again: "Avalda pakk uuesti" },
  post: { hide: "Peida", lead: "Avaldatud artikkel on ajakirjas kõigile näha.", title: "Avalda artikkel", again: "Avalda artikkel uuesti" },
} as const;

export function StatusButton({ what, status, checks, setStatus }: { what: "pack" | "post"; status: ContentStatus; checks: Checks; setStatus: SetStatus }) {
  const [open, setOpen] = useState(false);
  const label = statusLabel(what, status);
  return (
    <>
      <button type="button" className={`sg-btn ${status === "published" ? "sg-btn--ghost" : "sg-btn--primary"}`} onClick={() => setOpen(true)}>
        {label}
      </button>
      <StatusDialogs what={what} status={status} checks={checks} setStatus={setStatus} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** The words of the status button for a pack or an article in this status. */
export const statusLabel = (what: "pack" | "post", status: ContentStatus) => (status === "draft" ? "Avalda" : status === "published" ? WORDS[what].hide : "Avalda uuesti");

/** The dialog the status button opens, for a caller with its own button (a list row's menu). */
export function StatusDialogs({
  what,
  status,
  checks,
  setStatus,
  open,
  onClose,
}: {
  what: "pack" | "post";
  status: ContentStatus;
  checks: Checks;
  setStatus: SetStatus;
  open: boolean;
  onClose: () => void;
}) {
  const w = WORDS[what];
  if (status !== "published") return <PublishDialog title={status === "archived" ? w.again : w.title} lead={w.lead} checks={checks} setStatus={setStatus} open={open} onClose={onClose} />;
  if (what === "pack") return <UnpublishDialog setStatus={setStatus} open={open} onClose={onClose} />;
  return <HidePostDialog setStatus={setStatus} open={open} onClose={onClose} />;
}

function useStatusChange(setStatus: SetStatus, onDone: () => void) {
  const router = useRouter();
  const hub = useSaveHub();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const change = (status: ContentStatus) =>
    start(async () => {
      setError(null);
      hub?.flushAll(); // the last typed change goes first
      try {
        const r = await setStatus(status);
        if (!r.ok) return setError(r.errors?._ ?? Object.values(r.errors ?? {})[0] ?? "Ei õnnestunud.");
        onDone();
        router.refresh();
      } catch {
        setError("Ei õnnestunud. Kontrolli ühendust ja proovi uuesti.");
      }
    });
  return { pending, error, change };
}

function PublishDialog({ title, lead, checks: load, setStatus, open, onClose }: { title: string; lead: string; checks: Checks; setStatus: SetStatus; open: boolean; onClose: () => void }) {
  const [checks, setChecks] = useState<PublishChecks | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { pending, error, change } = useStatusChange(setStatus, onClose);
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
      const r = await load().catch(() => null);
      if (!live) return;
      if (r?.ok) setChecks(r.value);
      else setLoadError("Kontrolli ei õnnestunud teha. Proovi uuesti.");
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [open, load]);
  const ready = !!checks && checks.must.every((m) => m.ok);
  // a pack not played through since its last change: trying it is the main button, publishing stays possible
  const untried = checks?.tried && checks.tried.state !== "ok" ? checks.tried : null;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      actions={
        <>
          <button type="button" className="sg-btn sg-btn--ghost" onClick={onClose}>
            Loobu
          </button>
          <button
            type="button"
            className={`sg-btn ${untried ? "sg-btn--ghost" : "sg-btn--primary"}`}
            disabled={!ready || pending}
            aria-busy={pending || undefined}
            onClick={() => change("published")}
          >
            {untried ? "Avalda proovimata" : "Avalda"}
          </button>
          {untried ? (
            <TryLink href={untried.href} className="sg-btn sg-btn--primary">
              Proovi läbi
            </TryLink>
          ) : null}
        </>
      }
    >
      <p className={styles.dialogLead}>{lead}</p>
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
          {checks.tried?.state === "ok" ? (
            <ul className={styles.checks}>
              <li data-ok>
                <Icon name="check" size={16} />
                Läbi proovitud {checks.tried.at}
              </li>
            </ul>
          ) : untried ? (
            <p className={styles.tryNote}>
              <b>{untried.state === "changed" ? `Muudetud pärast proovimist (${untried.at})` : "Pole veel läbi proovitud"}</b>
              Mängi pakk enne avaldamist läbi, nagu ostja seda näeb. Seda näed ainult sina.
            </p>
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

function UnpublishDialog({ setStatus, open, onClose }: { setStatus: SetStatus; open: boolean; onClose: () => void }) {
  const { pending, error, change } = useStatusChange(setStatus, onClose);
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

function HidePostDialog({ setStatus, open, onClose }: { setStatus: SetStatus; open: boolean; onClose: () => void }) {
  const { pending, error, change } = useStatusChange(setStatus, onClose);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Peida artikkel"
      actions={
        <>
          <button type="button" className="sg-btn sg-btn--ghost" onClick={onClose}>
            Loobu
          </button>
          <button type="button" className="sg-btn sg-btn--primary" disabled={pending} aria-busy={pending || undefined} onClick={() => change("draft")}>
            Peida
          </button>
        </>
      }
    >
      <p className={styles.dialogLead}>Artikkel kaob ajakirjast ja selle link lakkab töötamast, kuni avaldad selle uuesti.</p>
      {error ? (
        <p className={styles.fieldError} role="alert">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
