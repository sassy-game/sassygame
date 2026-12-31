"use client";

import { useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import type { CampaignChecks } from "@/server/mails/campaign";
import type { ActionResult } from "./action-result";
import { Dialog } from "./dialog";
import { useAdminForm } from "./form-context";
import { Icon } from "./icons";
import styles from "./admin.module.css";
import css from "./letter-blocks.module.css";

// "Saada kõigile…" (canvas "E-mails", boards 19 and 24): saves the letter, asks the server who gets it and when, and shows
// that before anything goes. What would go wrong is said here, in place of the button. Rendered into <body>, so its
// buttons never reach the form around it.

const FAILED: ActionResult = { ok: false, errors: { _: "Ei õnnestunud. Kontrolli ühendust ja proovi uuesti." } };
const messageOf = (r: ActionResult) => (r.ok ? r.message : Object.values(r.errors ?? {})[0]);

export function CampaignSend({
  check,
  proof,
  start,
}: {
  /** Saves the form as it is and answers what sending it would do. */
  check: (fd: FormData) => Promise<ActionResult & { checks?: CampaignChecks }>;
  proof: (lang: string, fd: FormData) => Promise<ActionResult>;
  start: () => Promise<ActionResult>;
}) {
  const { lang } = useAdminForm();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [checks, setChecks] = useState<CampaignChecks | null>(null);
  const [note, setNote] = useState<ActionResult | null>(null);
  const [busy, go] = useTransition();
  const [doing, setDoing] = useState<"check" | "proof" | "send" | null>(null);

  const run = (what: "check" | "proof" | "send", work: () => Promise<void>) => {
    setDoing(what);
    setNote(null);
    go(async () => {
      try {
        await work();
      } catch {
        setNote(FAILED);
      }
      setDoing(null);
    });
  };
  const form = () => new FormData(button.current?.closest("form") ?? undefined);

  const ask = () =>
    run("check", async () => {
      const r = await check(form());
      if (r.checks) {
        setChecks(r.checks);
        setOpen(true);
      } else setNote(r);
    });
  const tryIt = () => run("proof", async () => setNote(await proof(lang, form())));
  const send = () =>
    run("send", async () => {
      const r = await start();
      // sent: the page comes back as the letter that has gone
      if (r.ok) setOpen(false);
      else setNote(r);
    });

  const n = checks?.total ?? 0;
  const people = n === 1 ? "1 inimesele" : `${n} inimesele`;
  const stop = !!checks?.problems.length;
  const working = doing === "proof" || doing === "send";
  return (
    <>
      <button ref={button} type="button" className="sg-btn sg-btn--primary sg-btn--sm" aria-haspopup="dialog" disabled={busy} onClick={ask}>
        {doing === "check" ? "Vaatan üle…" : "Saada kõigile…"}
      </button>
      {!open && note && !note.ok ? (
        <span role="alert" className={styles.fieldError}>
          {messageOf(note)}
        </span>
      ) : null}
      {checks
        ? createPortal(
            <Dialog
              open={open}
              onClose={() => setOpen(false)}
              busy={doing === "send"}
              title={stop ? "Kiri ei ole veel valmis" : `Saada ${people}?`}
              actions={
                <div className={css.buttons}>
                  {/* "Tagasi" (on a phone, the try) comes first, so it has the focus when the dialog opens: never the sending */}
                  <button type="button" className={`sg-btn sg-btn--ghost ${stop ? "" : styles.wideOnly}`} disabled={working} onClick={() => setOpen(false)}>
                    Tagasi
                  </button>
                  {stop ? null : (
                    <>
                      <button type="button" className={`sg-btn sg-btn--ghost ${styles.phoneOnly}`} disabled={working} onClick={tryIt}>
                        {doing === "proof" ? "Saadan…" : "Saada enne proov mulle"}
                      </button>
                      <button type="button" className="sg-btn sg-btn--primary" disabled={working} onClick={send}>
                        {doing === "send" ? "Saadan…" : `Saada ${people}`}
                      </button>
                    </>
                  )}
                </div>
              }
            >
              {stop ? (
                <ul className={css.stop}>
                  {checks.problems.map((p) => (
                    <li key={p}>
                      <Icon name="alert" size={18} />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <>
                  <p className={styles.dialogLead}>Saadetud kirja tagasi võtta ei saa. Saada enne endale proov.</p>
                  {checks.notes.length ? (
                    <ul className={css.know}>
                      {checks.notes.map((p) => (
                        <li key={p}>
                          <Icon name="alert" size={18} />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <dl className={css.plan}>
                    <Row label="Eesti keeles" value={checks.by.et} />
                    <Row label="Vene keeles" value={checks.by.ru} />
                    <Row label="Inglise keeles" value={checks.by.en} />
                    <Row label="Täna läheb" value={checks.today === 1 ? "1 kiri" : `${checks.today} kirja`} />
                    {checks.lastDay ? <Row label="Viimased lähevad" value={checks.lastDay} /> : null}
                  </dl>
                </>
              )}
              {note ? (
                <p role="status" className={styles.status} data-tone={note.ok ? "ok" : "bad"}>
                  {messageOf(note)}
                </p>
              ) : null}
            </Dialog>,
            document.body,
          )
        : null}
    </>
  );
}

const Row = ({ label, value }: { label: string; value: string | number }) => (
  <div>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);
