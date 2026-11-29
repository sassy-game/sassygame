/**
 * Tells an autosave form that something in it changed without an input event (a hidden value set by a cover upload, a
 * step added, removed or moved). The event bubbles to the form; outside an autosave form nothing listens.
 */
export function markFormChanged(from: Element | null | undefined) {
  from?.dispatchEvent(new Event("sg:changed", { bubbles: true }));
}
