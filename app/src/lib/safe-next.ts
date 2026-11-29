/** A same-site path to go to after sign-in, or the fallback. Rejects other origins ("//x", "/\\x", "https://…"). */
export function safeNext(value: unknown, fallback: string): string {
  if (typeof value !== "string" || value.length > 500) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\r\n]/.test(value)) return fallback;
  return value;
}
