import type { PhotoSource } from "./photos";

/**
 * A photo filling its box (object-fit: cover, set by the caller's class). Decorative: the text next to it says what it is.
 * The generated photos are WebP files already sized for phones and screens, with their own srcset, so a plain <img> is
 * used rather than next/image (which would resize them again on every deploy).
 */
export function Photo({ photo, sizes, className, priority = false }: { photo: PhotoSource; sizes: string; className?: string; priority?: boolean }) {
  return (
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
      style={photo.position ? { objectPosition: photo.position } : undefined}
    />
  );
}
