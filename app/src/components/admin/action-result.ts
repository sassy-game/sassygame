/** What an admin form action answers: done (with a note), or messages per field ("_" is the form's own). */
export type ActionResult = { ok: boolean; message?: string; errors?: Record<string, string> };

/** A server action an AdminForm can call (ids bound on the server). */
export type FormAction = (fd: FormData) => Promise<ActionResult>;
