// The browser's install offer (Chrome, Edge, Samsung Internet: the `beforeinstallprompt` event). The event fires once per page
// load, often before React has rendered anything, so it is caught here as soon as this module runs and kept for whoever asks.
// Importing this module from a component in the site layout would also catch an offer made on another page before a visitor
// opens /install with client-side navigation.

export type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
};

export type InstallState = "unavailable" | "ready" | "installed";

let offer: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    offer = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    installed = true;
    notify();
  });
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const installState = (): InstallState => (installed ? "installed" : offer ? "ready" : "unavailable");

/** Shows the browser's install dialog. The offer can be used once; after a refusal the browser may offer again later. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const event = offer;
  if (!event) return "unavailable";
  offer = null;
  notify();
  await event.prompt();
  const { outcome } = await event.userChoice;
  if (outcome === "accepted") installed = true;
  notify();
  return outcome;
}
