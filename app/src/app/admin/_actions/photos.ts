"use server";

import type { ActionResult } from "@/components/admin/action-result";
import { isPhotoPlace, savePlace } from "@/domain/site-photos";
import { adminAction, invalid, toResult } from "../_lib/action";

// Pildid: the photo of each place on the site and in play. Each place is its own autosave form.

export async function savePhotoPlaceAction(place: string, fd: FormData): Promise<ActionResult> {
  if (!isPhotoPlace(place)) return invalid({ _: "Tundmatu koht." });
  const raw = fd.get("value");
  return adminAction("save photo place", async (db) => toResult(await savePlace(db, place, typeof raw === "string" ? raw : "")), fd);
}
