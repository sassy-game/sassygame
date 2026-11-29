// The staging gate (src/proxy.ts): the cookie holds a hash of the passphrase, never the passphrase itself.

export const GATE_COOKIE = "sg_preview";

export async function gateValue(passphrase: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`sassygame-preview:${passphrase}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
