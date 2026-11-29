const BASE = "https://same.invalid";

/**
 * A same-site path to go to after sign-in, or the fallback. The value is resolved against a dummy origin and kept only when it
 * stays on that origin, so "//x", "/\\x", "https://…", "/\t/x" and the like are all refused. Returns path + query + hash.
 */
export function safeNext(value: unknown, fallback: string): string {
  if (typeof value !== "string" || value.length > 500 || !value.startsWith("/")) return fallback;
  if (/[\x00-\x20\x7f\\]/.test(value)) return fallback;
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
