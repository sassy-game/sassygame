"use server";

import { searchEverywhere, type Hit } from "@/domain/admin/search";
import { quietAction, type QuietResult } from "../_lib/action";

// Search everywhere (components/admin/command-search.tsx): reads only, renders nothing again.

export async function searchAction(q: string): Promise<QuietResult<Hit[]>> {
  return quietAction("search", async (db) => ({ ok: true, value: await searchEverywhere(db, String(q ?? "")) }));
}
