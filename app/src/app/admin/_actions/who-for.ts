"use server";

import type { ActionResult } from "@/components/admin/action-result";
import { formObject } from "@/domain/admin/form";
import { saveWhoFor } from "@/domain/who-for";
import { adminAction, toResult } from "../_lib/action";

// Lehed, Kellele mäng sobib?: the part of Home with four names. The form saves itself.

export async function saveWhoForAction(fd: FormData): Promise<ActionResult> {
  return adminAction("save who-for", async (db) => toResult(await saveWhoFor(db, formObject(fd))), fd);
}
