"use server";

import { isAutosave, type ActionResult } from "@/components/admin/action-result";
import { formObject } from "@/domain/admin/form";
import { isPageKey, parsePage, savePage } from "@/domain/admin/pages";
import { deletePost, parsePost, savePost } from "@/domain/admin/posts";
import { adminAction, idOf, invalid } from "../_lib/action";

// THE SASSY JOURNAL and the text pages.

export async function savePostAction(postId: string | null, fd: FormData): Promise<ActionResult> {
  return adminAction("save post", async (db) => {
    const parsed = parsePost(formObject(fd));
    if (!parsed.ok) return invalid(parsed.errors);
    const r = await savePost(db, postId ? idOf(postId) : null, parsed.value);
    if (!r.ok) return invalid(r.errors);
    return postId ? { ok: true, message: "Salvestatud." } : { ok: true, redirectTo: `/admin/posts/${r.value.id}` };
  }, fd);
}

export async function deletePostAction(postId: string): Promise<ActionResult> {
  return adminAction("delete post", async (db) => {
    await deletePost(db, idOf(postId));
    return { ok: true, redirectTo: "/admin/posts" };
  });
}

export async function savePageAction(key: string, fd: FormData): Promise<ActionResult> {
  return adminAction("save page", async (db) => {
    if (!isPageKey(key)) return invalid({ _: "Tundmatu leht." });
    // Only the explicit "material change" button raises the version, never an autosave.
    if (isAutosave(fd)) fd.delete("material");
    const parsed = parsePage(formObject(fd));
    if (!parsed.ok) return invalid(parsed.errors);
    const version = await savePage(db, key, parsed.value);
    return { ok: true, message: parsed.value.material ? `Salvestatud, uus versioon ${version}.` : `Salvestatud (versioon ${version}).` };
  }, fd);
}
