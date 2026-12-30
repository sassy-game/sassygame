/** The one spelling of an address the database keeps: trimmed and lowercased. */
export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/**
 * A plausible address (one @, a dot in the domain, no spaces, at most 254 characters) and nothing but the address: a mail
 * service reads `words <a@b.ee>` or `a@b.ee,c@d.ee` as more than that. Delivery is the real test.
 */
export function isEmail(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const v = value.trim();
  return v.length <= 254 && /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/.test(v);
}
