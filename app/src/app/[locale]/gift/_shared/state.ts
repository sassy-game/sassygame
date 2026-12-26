import type { PresentField } from "@/domain/presents";

/**
 * What the buying form shows after a try: the fields that are wrong, or why the payment did not start. `priceCents`: what
 * the button says; it changes only when the price did meanwhile.
 */
export type PresentState = { fields: PresentField[]; error: "gone" | "changed" | "rate" | "notAvailable" | "provider" | "server" | null; priceCents: number };

/** What is given: one pack, or the bundle's pick from each world. */
export type PresentItem = { slug: string } | { picks: Record<string, string> };
