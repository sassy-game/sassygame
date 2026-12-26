import { EmojiText } from "@/components/content/emoji-text";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import styles from "./present.module.css";

/** What is given, in one row: its photo (a bundle: its three), its name, a line about it and the price. */
export function PresentPack({ photos, title, sub, price }: { photos: PhotoSource[]; title: string; sub: string; price: string }) {
  const thumbs = photos.map((p, i) => <Photo key={i} photo={p} className={styles.thumb} sizes="60px" />);
  return (
    <div className={`sg-panel ${styles.pack}`}>
      {thumbs.length > 1 ? <span className={styles.thumbs}>{thumbs}</span> : thumbs}
      <span className={styles.packText}>
        <span className={styles.packTitle}>
          <EmojiText text={title} />
        </span>
        <span className={styles.packSub}>
          <EmojiText text={sub} />
        </span>
      </span>
      <span className={styles.packPrice}>{price}</span>
    </div>
  );
}
