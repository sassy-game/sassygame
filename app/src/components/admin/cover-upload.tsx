"use client";

import { useEffect, useId, useRef, useState } from "react";
import { PhotoCard } from "@/components/packs/photo-card";
import type { PhotoSource } from "@/components/photo/photos";
import { mediaUrl } from "@/server/media-url";
import { FieldError } from "./fields";
import { markFormChanged } from "./form-change";
import { useBusyStatus } from "./save-hub";
import { useRestore } from "./use-restore";
import styles from "./admin.module.css";

// A cover image: pick a file, it is uploaded at once (POST /admin/api/upload) and its key goes into the hidden field
// that the form saves. A big photo is made smaller in the browser first (at most 2400 px, WebP or JPEG), so it stays far
// below the server's 5 MB and Vercel's 4.5 MB request limit; the server checks type, size and bytes again anyway.

const ACCEPT = ["image/jpeg", "image/png", "image/webp"];
const MAX_EDGE = 2400;
/** Files above this are made smaller even when they are not too wide. */
const SHRINK_ABOVE = 1.5 * 1024 * 1024;
const MAX_BYTES = 5 * 1024 * 1024;
/** A letter's picture is shown at most 390 px wide: this is sharp on every screen, and light. */
const LETTER_EDGE = 1200;

const ERRORS: Record<string, string> = {
  type: "Ainult JPEG, PNG või WebP.",
  size: "Pilt on liiga suur (kuni 5 MB).",
  empty: "Fail on tühi.",
  content: "See fail ei ole päris pilt.",
  storage: "Pilte ei saa praegu üles laadida. Anna Dimile teada.",
  session: "Oled vahepeal välja logitud. Logi uuesti sisse.",
  origin: "Pilti ei saanud saata. Laadi leht uuesti ja proovi siis.",
  server: "Üleslaadimine ebaõnnestus, proovi uuesti.",
};

async function decode(file: File): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(file);
  } catch {
    return null;
  }
}

/** The file as it is when small enough, else re-encoded at most 2400 px wide or tall. For a letter: a smaller JPEG. */
async function shrink(file: File, forLetter: boolean): Promise<File> {
  const bitmap = await decode(file);
  if (!bitmap) return file;
  const scale = Math.min(1, (forLetter ? LETTER_EDGE : MAX_EDGE) / Math.max(bitmap.width, bitmap.height));
  if (!forLetter && scale === 1 && file.size <= SHRINK_ABOVE) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = forLetter ? null : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
  const out = blob && blob.type === "image/webp" ? blob : await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
  if (!out || (out.size >= file.size && (!forLetter || file.type === "image/jpeg"))) return file;
  return new File([out], out.type === "image/webp" ? "cover.webp" : "cover.jpg", { type: out.type });
}

/**
 * Uploads one picked image (made smaller first when big). The stored key, or the error to show, in Estonian.
 * Also used by the photo picker (Pildid, letters). `forLetter`: stored as a JPEG, which every mail program can show.
 */
export async function uploadImage(picked: File, { forLetter = false } = {}): Promise<{ key: string } | { error: string }> {
  if (!ACCEPT.includes(picked.type)) return { error: ERRORS.type };
  try {
    const file = await shrink(picked, forLetter);
    if (file.size > MAX_BYTES) return { error: ERRORS.size };
    const body = new FormData();
    body.set("file", file);
    const res = await fetch("/admin/api/upload", { method: "POST", body, credentials: "same-origin" });
    const json = (await res.json().catch(() => null)) as { ok?: boolean; key?: string; error?: string } | null;
    if (res.ok && json?.ok && json.key) return { key: json.key };
    return { error: ERRORS[json?.error ?? ""] ?? (res.status === 401 ? ERRORS.session : ERRORS.server) };
  } catch {
    return { error: ERRORS.server };
  }
}

export const IMAGE_TYPES = ACCEPT;

/** A pack's place in the store: shown as the store's photo card, with this ready photo until a cover is uploaded. */
export type StoreLook = { title: string; kicker: string; sub: string; fallback: PhotoSource };

export function CoverUpload({
  name = "coverKey",
  label = "Kaanepilt",
  defaultValue,
  wide = false,
  store,
  ready,
}: {
  name?: string;
  label?: string;
  defaultValue: string | null;
  wide?: boolean;
  /** A pack: the preview is the store's photo card ("Nii näeb poes") in place of the bare picture. */
  store?: StoreLook;
  /** What the site shows until a picture is uploaded, for a place that never stays empty (an article), and where it stands there. */
  ready?: { photo: PhotoSource; hint: string };
}) {
  const id = useId();
  const [key, setKey] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hidden = useRef<HTMLInputElement>(null);
  useBusyStatus(busy);
  useRestore(hidden, (values) => {
    const kept = values(name);
    if (kept?.length) setKey(kept[0]);
  });
  // a new or removed picture changes only the hidden field: tell an autosave form (compared, so a re-run does nothing)
  const lastKey = useRef(key);
  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    markFormChanged(hidden.current);
  }, [key]);

  async function upload(picked: File) {
    setError(null);
    setBusy(true);
    const r = await uploadImage(picked);
    setBusy(false);
    if ("key" in r) setKey(r.key);
    else setError(r.error);
  }

  const url = mediaUrl(key);
  return (
    <div className="sg-field">
      <span className={styles.label}>{label}</span>
      <div className={styles.cover}>
        {store ? (
          <figure className={styles.storeLook}>
            <figcaption className={styles.hint}>{url ? "Nii näeb poes" : "Nii näeb poes: valmis foto, kuni oma kaanepilti pole"}</figcaption>
            <div className={styles.night}>
              <PhotoCard photo={url ? { src: url } : store.fallback} title={store.title} kicker={store.kicker} sub={store.sub} />
            </div>
          </figure>
        ) : (
          <div className={styles.coverPreview} data-wide={wide || undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded image of any size, shown as it is */}
            {url ? <img src={url} alt="" /> : ready ? <img src={ready.photo.src} alt="" style={{ objectPosition: ready.photo.position }} /> : <span>Pilti pole</span>}
          </div>
        )}
        <div className={styles.stack} style={{ gap: "0.4rem" }}>
          {ready ? <span className={styles.hint}>{url ? ready.hint : `${ready.hint} Praegu näitab leht siin valmis fotot, kuni lisad oma pildi.`}</span> : null}
          <input ref={hidden} type="hidden" name={name} value={key} />
          <input
            id={id}
            type="file"
            data-autosave="off"
            accept={ACCEPT.join(",")}
            className={styles.fileInput}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
          />
          <span className={styles.row}>
            <label htmlFor={id} className="sg-btn sg-btn--ghost" aria-disabled={busy}>
              {busy ? "Laadin üles…" : url ? "Vaheta pilt" : "Lae pilt üles"}
            </label>
            {url ? (
              <button type="button" className={styles.iconBtn} onClick={() => setKey("")}>
                Eemalda
              </button>
            ) : null}
          </span>
          <span className={styles.hint}>JPEG, PNG või WebP, kuni 5 MB. Suur foto tehakse enne saatmist väiksemaks.</span>
          {error ? (
            <span className={styles.fieldError} role="alert">
              {error}
            </span>
          ) : null}
          <FieldError name={name} />
        </div>
      </div>
    </div>
  );
}
