"use server";

import type { ActionResult } from "@/components/admin/action-result";
import { formObject } from "@/domain/admin/form";
import { saveBundleForm } from "@/domain/bundle";
import { adminAction, invalid, toResult } from "../_lib/action";

// Pakid, Kolm maailma: the bundle's two forms. Each saves itself.

export async function saveBundleAction(part: string, fd: FormData): Promise<ActionResult> {
  if (part !== "settings" && part !== "packs") return invalid({ _: "Tundmatu osa." });
  return adminAction("save bundle", async (db) => toResult(await saveBundleForm(db, part, formObject(fd))), fd);
}
