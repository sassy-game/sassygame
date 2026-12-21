"use client";

import { useEffect, useId, useRef, useState } from "react";
import { photo, PHOTOS, type PhotoName } from "@/components/photo/photos";
import { mediaUrl } from "@/server/media-url";
import { IMAGE_TYPES, uploadImage } from "./cover-upload";
import { FieldError } from "./fields";
import { markFormChanged } from "./form-change";
import { Icon } from "./icons";
import { useLinger } from "./motion";
import { useSheetDrag } from "./sheet-drag";
import styles from "./admin.module.css";

// One photo place of the site or the game (Pildid), drawn on the page's map of the site in its own spot and shape. A tap
// opens the picker: how the photo looks where it is shown, and three ways to change it: upload her own, choose one of
// ours, or go back to the default. The choice goes into the hidden field "value", which the place's autosave form saves
// at once ("" = default, "photo:<name>", "media:<key>", or "none" for an extra photo of a world's page left out). The picker is a native modal <dialog>: Escape, a tap beside it,
// "Sulge" and Android's back gesture close it; on a phone and a tablet it is a sheet that can be dragged down.

const small = (name: PhotoName) => `/photos/${name}-480.webp`;

function srcOf(value: string, fallback: PhotoName): string | null {
  if (value === "none") return null;
  if (value.startsWith("photo:")) return small(value.slice(6) as PhotoName);
  if (value.startsWith("media:")) return mediaUrl(value.slice(6));
  return small(fallback);
}

/**
 * How the place is cut on the site: a phone screen, a card, or a wide strip. `wide`: the site shows a photo's wide
 * version there when it has one (Home on a computer), so the preview does too.
 */
export type PlaceView = { shape: "phone" | "card" | "wide"; label: string; wide?: boolean };

export function PhotoPlace({
  label,
  hint,
  defaultValue,
  fallback,
  views,
  hideable = false,
}: {
  label: string;
  hint: string;
  defaultValue: string;
  fallback: PhotoName;
  /** Where the photo is shown, one preview each (one or two). */
  views: PlaceView[];
  /** The place can be left without a photo ("Ära näita"): the extra photos at the top of a world's page. */
  hideable?: boolean;
}) {
  const id = useId();
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = useLinger(open);
  const close = () => setOpen(false);
  const drag = useSheetDrag(dialog, close);

  // the choice changes only the hidden field: tell the autosave form (compared, so a re-run does nothing)
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    markFormChanged(hidden.current);
  }, [value]);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  async function upload(file: File) {
    setError(null);
    setBusy(true);
    const r = await uploadImage(file);
    setBusy(false);
    if ("key" in r) setValue(`media:${r.key}`);
    else setError(r.error);
  }

  const ours = value.startsWith("photo:") ? (value.slice(6) as PhotoName) : null;
  const own = value.startsWith("media:");
  const none = value === "none";
  const state = none ? "Seda fotot lehel ei näidata" : own ? "Oma pilt" : ours ? "Valitud meie fotode seast" : "Vaikimisi foto";
  const stateShort = none ? "Ei näidata" : own ? "Oma pilt" : ours ? "Meie foto" : "Vaikimisi foto";
  const chosen = ours ?? (value === "" ? fallback : null);
  const src = srcOf(value, fallback);
  const position = own ? undefined : photo(ours ?? fallback).position;
  const wideSrc = own ? undefined : photo(ours ?? fallback).wide?.src;

  return (
    <>
      <button
        type="button"
        className={styles.mapTile}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${label}: ${stateShort.toLowerCase()}. Vaheta pilt`}
        onClick={() => setOpen(true)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded image of any size, or one of the pre-sized WebP photos */}
        {src ? <img src={src} alt="" style={{ objectPosition: position }} /> : null}
        <span className={`${styles.mapEdit} ${styles.night}`} aria-hidden="true">
          <Icon name="pencil" size={16} />
        </span>
        <span className={`${styles.mapText} ${styles.night}`}>
          <b>{label}</b>
          <small>{stateShort}</small>
        </span>
      </button>
      <input ref={hidden} type="hidden" name="value" value={value} />
      <FieldError name="value" />

      <dialog
        ref={dialog}
        className={styles.picker}
        aria-labelledby={`${id}-title`}
        onClose={close}
        onClick={(e) => {
          // a tap beside the panel or the sheet (on the dialog itself, outside its content) closes it
          if (e.target === e.currentTarget) close();
        }}
      >
        {shown ? (
          <div className={styles.pickerBody}>
            <div className={styles.pickerHead} {...drag}>
              <span className={styles.grab} aria-hidden="true" />
              <div>
                <h2 id={`${id}-title`}>{label}</h2>
                <p>{hint}</p>
              </div>
              <button type="button" className={styles.pickerClose} aria-label="Sulge" onClick={close}>
                <Icon name="x" size={18} />
              </button>
            </div>

            <div className={styles.pickerViews}>
              {views.map((v) => (
                <figure key={v.label}>
                  <div className={styles.pickerFrame} data-shape={v.shape}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- the same image as the tile, cut as on the site */}
                    {v.wide && wideSrc ? <img src={wideSrc} alt="" /> : src ? <img src={src} alt="" style={{ objectPosition: position }} /> : null}
                  </div>
                  <figcaption>{v.label}</figcaption>
                </figure>
              ))}
            </div>

            <p className={styles.pickerState} role="status">
              <b>{state}</b> · valik salvestub kohe
            </p>

            <input
              id={`${id}-file`}
              type="file"
              data-autosave="off"
              accept={IMAGE_TYPES.join(",")}
              className={styles.fileInput}
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void upload(f);
              }}
            />
            <div className={styles.pickerActions}>
              <label htmlFor={`${id}-file`} className="sg-btn sg-btn--primary" aria-disabled={busy}>
                {busy ? <span className={styles.spin} aria-hidden="true" /> : <Icon name="upload" size={18} />}
                {busy ? "Laadin üles…" : "Lae oma pilt üles"}
              </label>
              <button type="button" className="sg-btn sg-btn--quiet" disabled={value === ""} onClick={() => setValue("")}>
                Vaikimisi tagasi
              </button>
              {hideable ? (
                <button type="button" className="sg-btn sg-btn--quiet" disabled={none} onClick={() => setValue("none")}>
                  Ära näita
                </button>
              ) : null}
            </div>
            {error ? (
              <span className={styles.fieldError} role="alert">
                {error}
              </span>
            ) : (
              <span className={styles.hint}>Oma pilt: JPEG, PNG või WebP kuni 5 MB.</span>
            )}

            <div className={styles.pickerSub}>
              <b>Või vali meie fotode seast</b>
              <small>{PHOTOS.length} fotot</small>
            </div>
            <div className={styles.pickerGrid} role="group" aria-label={`${label}: vali foto`}>
              {PHOTOS.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={chosen === name}
                  aria-label={name === fallback ? `${name} (vaikimisi)` : name}
                  onClick={() => setValue(name === fallback ? "" : `photo:${name}`)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP thumbnails */}
                  <img src={small(name)} alt="" loading="lazy" style={{ objectPosition: photo(name).position }} />
                  {chosen === name ? (
                    <span className={styles.pickerCheck} aria-hidden="true">
                      <Icon name="check" size={14} />
                    </span>
                  ) : null}
                  {name === fallback ? <span className={`${styles.pickerDefault} ${styles.night}`}>Vaikimisi</span> : null}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
