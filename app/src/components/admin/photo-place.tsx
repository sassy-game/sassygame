"use client";

import { useEffect, useRef, useState } from "react";
import { photo, type PhotoName } from "@/components/photo/photos";
import { FieldError } from "./fields";
import { markFormChanged } from "./form-change";
import { Icon } from "./icons";
import { oursIn, PhotoPicker, photoSrc, type PlaceView } from "./photo-picker";
import { useRestore } from "./use-restore";
import styles from "./admin.module.css";

// One photo place of the site or the game (Pildid), drawn on the page's map of the site in its own spot and shape. A tap
// opens the picker (photo-picker.tsx). The choice goes into the hidden field "value", which the place's autosave form
// saves at once.

export type { PlaceView };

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
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const hidden = useRef<HTMLInputElement>(null);
  useRestore(hidden, (values) => {
    const kept = values("value");
    if (kept?.length) setValue(kept[0]);
  });

  // the choice changes only the hidden field: tell the autosave form (compared, so a re-run does nothing)
  const last = useRef(value);
  useEffect(() => {
    if (last.current === value) return;
    last.current = value;
    markFormChanged(hidden.current);
  }, [value]);

  const ours = oursIn(value);
  const own = value.startsWith("media:");
  const stateShort = value === "none" ? "Ei näidata" : own ? "Oma pilt" : ours ? "Meie foto" : "Vaikimisi foto";
  const src = photoSrc(value, fallback);
  const position = own ? undefined : photo(ours ?? fallback).position;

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

      <PhotoPicker {...{ open, label, hint, value, fallback, views, hideable }} onClose={() => setOpen(false)} onChange={setValue} />
    </>
  );
}
