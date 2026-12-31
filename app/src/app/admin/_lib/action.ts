import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, type Db } from "@/db/client";
import type { FieldErrors, FormResult } from "@/domain/admin/form";
import { logFailure } from "@/server/log";
import { isAutosave, SIGNED_OUT, type ActionResult } from "@/components/admin/action-result";
import type { CurrentUser } from "@/server/session";
import { actionAdmin, NotAdminError } from "./guard";

// The frame of every admin server action: the admin check first, then the work; a failure is logged (never the data)
// and told in Estonian; somebody signed out meanwhile is told so, with their text still on the screen. After a change,
// everything is rendered again (the admin page and the public pages it feeds); a redirect, when asked for, comes last
// (it throws, so never inside the try).

type Outcome = ActionResult & { redirectTo?: string };

export const signedOut = () => ({ ok: false as const, session: true, errors: { _: SIGNED_OUT } });

export async function adminAction(where: string, work: (db: Db, admin: CurrentUser) => Promise<Outcome>, fd?: FormData): Promise<ActionResult> {
  let outcome: Outcome;
  try {
    const admin = await actionAdmin();
    if (!admin) return signedOut();
    outcome = await work(getDb(), admin);
  } catch (e) {
    if (e instanceof NotAdminError) throw e;
    logFailure(`[admin] ${where}`, e);
    return { ok: false, retry: true, errors: { _: "Ei õnnestunud. Proovi uuesti." } };
  }
  // An autosave (`fd` carries AUTOSAVE_FIELD) renders nothing again: no page reads cached data, so only the admin's own
  // screen would be refreshed, and the form already shows what was saved.
  if (outcome.ok && !isAutosave(fd)) revalidatePath("/", "layout");
  if (outcome.ok && outcome.redirectTo) redirect(outcome.redirectTo);
  return { ok: outcome.ok, message: outcome.message, errors: outcome.errors };
}

/** A domain result as the form sees it. */
export function toResult<T>(r: FormResult<T>, message = "Salvestatud."): ActionResult {
  return r.ok ? { ok: true, message: r.message ?? message } : { ok: false, errors: r.errors };
}

export const invalid = (errors: FieldErrors): ActionResult => ({ ok: false, errors });

/** An id passed to an action (bound on the server, but checked anyway). */
export const idOf = (v: unknown) => z.uuid().parse(v);

/** What a quiet action answers: the stored value, or messages per field; `retry` and `session` as in ActionResult. */
export type QuietResult<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string>; retry?: boolean; session?: boolean };

/**
 * An admin action for an editor that keeps its own state (the card table): the admin check, the work, and the stored
 * value back. Nothing is rendered again: the editor already shows the change, and no public page caches data.
 */
export async function quietAction<T>(where: string, work: (db: Db) => Promise<FormResult<T>>): Promise<QuietResult<T>> {
  try {
    if (!(await actionAdmin())) return signedOut();
    const r = await work(getDb());
    return r.ok ? { ok: true, value: r.value } : { ok: false, errors: r.errors };
  } catch (e) {
    if (e instanceof NotAdminError) throw e;
    logFailure(`[admin] ${where}`, e);
    return { ok: false, errors: { _: "Salvestamine ebaõnnestus." }, retry: true };
  }
}
