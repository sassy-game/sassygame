"use client";

import { useEffect, useId, useRef, useState } from "react";
import { photo, PHOTOS, type PhotoName } from "@/components/photo/photos";
import { mediaUrl } from "@/server/media-url";
import { IMAGE_TYPES, uploadImage } from "./cover-upload";
import { FieldError } from "./fields";
import { markFormChanged } from "./form-change";
import styles from "./admin.module.css";

// One photo place of the site or the game (Pildid): what is there now, and three ways to change it: upload her own,
// choose one of ours, or go back to the default. The choice goes into the hidden field "value", which the place's
// autosave form saves ("" = default, "photo:<name>", "media:<key>").

const small = (name: PhotoName) => `/photos/${name}-480.webp`;

function srcOf(value: string, fallback: PhotoName): string {
  if (value.startsWith("photo:")) return small(value.slice(6) as PhotoName);
  if (value.startsWith("media:")) return mediaUrl(value.slice(6));
  return small(fallback);
}

export function PhotoPlace({
  label,
  hint,
  defaultValue,
  fallback,
  shape = "tall",
}: {
  label: string;
  hint: string;
  defaultValue: string;
  fallback: PhotoName;
  /** The preview's form, like the place on the site: tall (a phone screen, a card) or wide. */
  shape?: "tall" | "wide";
}) {
  const id = useId();
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hidden = useRef<HTMLInputElement>(null);
  // the choice changes only the hidden field: tell the autosave form (compared, so a re-run does nothing)
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    markFormChanged(hidden.current);
  }, [value]);

  async function upload(file: File) {
    setError(null);
    setBusy(true);
    const r = await uploadImage(file);
    setBusy(false);
    if ("key" in r) setValue(`media:${r.key}`);
    else setError(r.error);
  }

  const state = value.startsWith("media:") ? "Oma pilt" : value.startsWith("photo:") ? "Valitud meie fotode seast" : "Vaikimisi foto";
  const chosen = value.startsWith("photo:") ? value.slice(6) : value === "" ? fallback : null;

  return (
    <div className={styles.place}>
      <div className={styles.placePreview} data-shape={shape}>
        {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded image of any size, or one of the pre-sized WebP photos */}
        <img src={srcOf(value, fallback)} alt="" style={{ objectPosition: value === "" ? photo(fallback).position : undefined }} />
      </div>
      <div className={styles.placeBody}>
        <div className={styles.placeHead}>
          <b>{label}</b>
          <span className={styles.hint}>{hint}</span>
          <span className={styles.placeState}>{state}</span>
        </div>
        <input ref={hidden} type="hidden" name="value" value={value} />
        <input
          id={id}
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
        <span className={styles.row}>
          <label htmlFor={id} className="sg-btn sg-btn--ghost" aria-disabled={busy}>
            {busy ? "Laadin üles…" : "Lae oma pilt üles"}
          </label>
          <button type="button" className="sg-btn sg-btn--quiet" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "Peida fotod" : "Vali meie fotode seast"}
          </button>
          {value !== "" ? (
            <button type="button" className={styles.iconBtn} onClick={() => setValue("")}>
              Vaikimisi tagasi
            </button>
          ) : null}
        </span>
        {error ? (
          <span className={styles.fieldError} role="alert">
            {error}
          </span>
        ) : null}
        <FieldError name="value" />
        {open ? (
          <div className={styles.placeChoices} role="group" aria-label={`${label}: vali foto`}>
            {PHOTOS.map((name) => (
              <button
                key={name}
                type="button"
                className={styles.placeChoice}
                aria-pressed={chosen === name}
                aria-label={name === fallback ? `${name} (vaikimisi)` : name}
                onClick={() => setValue(name === fallback ? "" : `photo:${name}`)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP thumbnails */}
                <img src={small(name)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
