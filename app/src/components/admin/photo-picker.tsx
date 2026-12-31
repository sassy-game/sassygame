"use client";

import { useEffect, useId, useRef, useState } from "react";
import { photo, PHOTOS, type PhotoName } from "@/components/photo/photos";
import { mediaUrl } from "@/server/media-url";
import { IMAGE_TYPES, uploadImage } from "./cover-upload";
import { Icon } from "./icons";
import { useLinger } from "./motion";
import { useBusyStatus } from "./save-hub";
import { useSheetDrag } from "./sheet-drag";
import styles from "./admin.module.css";

// The picker behind every photo the owner can change (Pildid, a letter's picture): how the photo looks where it is shown,
// and the ways to change it: upload her own, choose one of ours, or go back to the default. It only says what was chosen;
// whoever opened it keeps the value ("" = default, "photo:<name>", "media:<key>", or "none" for an extra photo of a
// world's page left out). A native modal <dialog>: Escape, a tap beside it, "Sulge" and Android's back gesture close it;
// on a phone and a tablet it is a sheet that can be dragged down.

const small = (name: PhotoName) => `/photos/${name}-480.webp`;

/** The picture of a value; null: nothing is shown ("none", or no value and no default). */
export function photoSrc(value: string, fallback?: PhotoName): string | null {
  if (value === "none") return null;
  if (value.startsWith("photo:")) return small(value.slice(6) as PhotoName);
  if (value.startsWith("media:")) return mediaUrl(value.slice(6));
  return fallback ? small(fallback) : null;
}

/** Our photo's name in a value; null for her own, for none and for the default. */
export const oursIn = (value: string) => (value.startsWith("photo:") ? (value.slice(6) as PhotoName) : null);

/**
 * How the place is cut on the site: a phone screen, a card, or a wide strip. `wide`: the site shows a photo's wide
 * version there when it has one (Home on a computer), so the preview does too.
 */
export type PlaceView = { shape: "phone" | "card" | "wide"; label: string; wide?: boolean };

export function PhotoPicker({
  open,
  onClose,
  label,
  hint,
  value,
  onChange,
  fallback,
  views,
  hideable = false,
  forLetter = false,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  /** The place's own photo, shown while nothing is chosen; without one there is no way "back to the default". */
  fallback?: PhotoName;
  /** Where the photo is shown, one preview each (one or two). */
  views: PlaceView[];
  /** The place can be left without a photo ("Ära näita"): the extra photos at the top of a world's page. */
  hideable?: boolean;
  /** An upload becomes a small JPEG: some mail programs show no other kind. */
  forLetter?: boolean;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useBusyStatus(busy);
  const shown = useLinger(open);
  const drag = useSheetDrag(dialog, onClose);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  async function upload(file: File) {
    setError(null);
    setBusy(true);
    const r = await uploadImage(file, { forLetter });
    setBusy(false);
    if ("key" in r) onChange(`media:${r.key}`);
    else setError(r.error);
  }

  const ours = oursIn(value);
  const own = value.startsWith("media:");
  const none = value === "none";
  const state = none ? "Seda fotot lehel ei näidata" : own ? "Oma pilt" : ours ? "Valitud meie fotode seast" : "Vaikimisi foto";
  const chosen = ours ?? (value === "" ? fallback : null);
  const src = photoSrc(value, fallback);
  const cut = own ? undefined : (ours ?? fallback);
  const position = cut && photo(cut).position;
  const wideSrc = cut && photo(cut).wide?.src;

  return (
    <dialog
      ref={dialog}
      className={styles.picker}
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      onClick={(e) => {
        // a tap beside the panel or the sheet (on the dialog itself, outside its content) closes it
        if (e.target === e.currentTarget) onClose();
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
            <button type="button" className={styles.pickerClose} aria-label="Sulge" onClick={onClose}>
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
            {fallback ? (
              <button type="button" className="sg-btn sg-btn--quiet" disabled={value === ""} onClick={() => onChange("")}>
                Vaikimisi tagasi
              </button>
            ) : null}
            {hideable ? (
              <button type="button" className="sg-btn sg-btn--quiet" disabled={none} onClick={() => onChange("none")}>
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
            {PHOTOS.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={chosen === name}
                aria-label={`Foto ${i + 1}${name === fallback ? " (vaikimisi)" : ""}`}
                onClick={() => onChange(name === fallback ? "" : `photo:${name}`)}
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
  );
}
