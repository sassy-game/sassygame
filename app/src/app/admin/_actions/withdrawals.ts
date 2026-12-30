"use server";

import type { ActionResult } from "@/components/admin/action-result";
import { formObject } from "@/domain/admin/form";
import { markWithdrawal, saveWithdrawalNote } from "@/domain/admin/withdrawals";
import { adminAction, idOf, toResult } from "../_lib/action";

// Taganemised: the owner's note on a buyer's statement, and marking it done.

export async function saveWithdrawalNoteAction(id: string, fd: FormData): Promise<ActionResult> {
  return adminAction("save withdrawal note", async (db) => toResult(await saveWithdrawalNote(db, idOf(id), formObject(fd))), fd);
}

export async function markWithdrawalAction(id: string, done: boolean): Promise<ActionResult> {
  return adminAction("mark withdrawal", async (db) => toResult(await markWithdrawal(db, idOf(id), done === true)));
}
