import type { PhotoSource } from "./photos";

/**
 * A photo filling its box (object-fit: cover, set by the caller's class). Decorative: the text next to it says what it is.
 * The generated photos are WebP files already sized for phones and screens, with their own srcset, so a plain <img> is
 * used rather than next/image (which would resize them again on every deploy).
 *
 * `on`: marks the photo whose turn it is where several take turns (photo-turns.tsx).
 *
 * `wideFrom` (a media query): from there on, a photo with a wide version shows that one instead, and centred (the wide
 * version is composed for it). The caller's class then gives the box its wide shape.
 */
export function Photo({
  photo,
  sizes,
  className,
  priority = false,
  wideFrom,
  on,
}: {
  photo: PhotoSource;
  sizes: string;
  className?: string;
  priority?: boolean;
  wideFrom?: string;
  on?: boolean;
}) {
  const img = (
    // eslint-disable-next-line @next/next/no-img-element -- pre-sized WebP files with their own srcset (see above)
    <img
      className={className}
      src={photo.src}
      srcSet={photo.srcSet}
      sizes={photo.srcSet ? sizes : undefined}
      alt=""
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      data-wide={wideFrom && photo.wide ? "" : undefined}
      data-on={on ? "" : undefined}
      style={photo.position ? { objectPosition: photo.position } : undefined}
    />
  );
  if (!wideFrom || !photo.wide) return img;
  return (
    <picture>
      <source media={wideFrom} srcSet={photo.wide.srcSet} sizes="100vw" />
      {img}
    </picture>
  );
}
