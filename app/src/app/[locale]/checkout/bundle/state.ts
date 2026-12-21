/** What the bundle's pay button shows under it: nothing, or why the payment did not start. */
export type BundlePayState = { error: "rate" | "notAvailable" | "provider" | "server" | null };
