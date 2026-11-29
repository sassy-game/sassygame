import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb, type Db } from "@/db/client";
import type { FieldErrors, FormResult } from "@/domain/admin/form";
import { logFailure } from "@/server/log";
import { isAutosave, type ActionResult } from "@/components/admin/action-result";
import { requireAdmin } from "./guard";

// The frame of every admin server action: the admin check first, then the work; a failure is logged (never the data)
// and told in Estonian; after a change, everything is rendered again (the admin page and the public pages it feeds);
// a redirect, when asked for, comes last (it throws, so never inside the try).

type Outcome = ActionResult & { redirectTo?: string };

export async function adminAction(where: string, work: (db: Db) => Promise<Outcome>, fd?: FormData): Promise<ActionResult> {
  await requireAdmin();
  let outcome: Outcome;
  try {
    outcome = await work(getDb());
  } catch (e) {
    logFailure(`[admin] ${where}`, e);
    return { ok: false, errors: { _: "Salvestamine ebaõnnestus. Proovi uuesti." } };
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
