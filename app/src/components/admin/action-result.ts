/** What an admin form action answers: done (with a note), or messages per field ("_" is the form's own). */
export type ActionResult = { ok: boolean; message?: string; errors?: Record<string, string> };

/**
 * The field an autosave adds to the form data. An autosave changes nothing else on the screen, so the action skips
 * rendering the page again (the form keeps what was typed; the page refreshes when the person leaves the form).
 */
export const AUTOSAVE_FIELD = "_autosave";

export const isAutosave = (fd: FormData | undefined) => fd?.get(AUTOSAVE_FIELD) === "1";

/** A server action an AdminForm can call (ids bound on the server). */
export type FormAction = (fd: FormData) => Promise<ActionResult>;
