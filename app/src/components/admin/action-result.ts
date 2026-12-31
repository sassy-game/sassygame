/**
 * What an admin form action answers: done (with a note), or messages per field ("_" is the form's own). `retry`: the
 * server failed, not the input, so the same thing can be sent again. `session`: signed out meanwhile.
 */
export type ActionResult = { ok: boolean; message?: string; errors?: Record<string, string>; retry?: boolean; session?: boolean };

/** Said wherever an action finds nobody signed in. */
export const SIGNED_OUT = "Oled vahepeal välja logitud. Logi teises aknas uuesti sisse ja proovi siis uuesti.";

/**
 * The field an autosave adds to the form data. An autosave changes nothing else on the screen, so the action skips
 * rendering the page again (the form keeps what was typed; the page refreshes when the person leaves the form).
 */
export const AUTOSAVE_FIELD = "_autosave";

export const isAutosave = (fd: FormData | undefined) => fd?.get(AUTOSAVE_FIELD) === "1";

/** A server action an AdminForm can call (ids bound on the server). */
export type FormAction = (fd: FormData) => Promise<ActionResult>;
