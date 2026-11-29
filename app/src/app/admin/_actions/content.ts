"use server";

import { isAutosave, type ActionResult } from "@/components/admin/action-result";
import { formObject } from "@/domain/admin/form";
import { isPageKey, parsePage, savePage } from "@/domain/admin/pages";
import { createDraftPost, deletePost, POST_PARTS, updatePostPart } from "@/domain/admin/posts";
import { postChecks, setPostStatus, type ContentStatus, type PublishChecks } from "@/domain/admin/publish";
import { z } from "zod";
import { adminAction, idOf, invalid, quietAction, toResult, type QuietResult } from "../_lib/action";

// THE SASSY JOURNAL and the text pages.

/** "+ Uus artikkel": an empty draft, and its editor opens. */
export async function createDraftPostAction(): Promise<ActionResult> {
  return adminAction("create draft post", async (db) => {
    const { id } = await createDraftPost(db);
    return { ok: true, redirectTo: `/admin/posts/${id}` };
  });
}

/** One part of the article editor (texts, meta, address): each is its own autosave form. */
export async function savePostPartAction(postId: string, part: string, fd: FormData): Promise<ActionResult> {
  return adminAction("save post part", async (db) => toResult(await updatePostPart(db, idOf(postId), z.enum(POST_PARTS).parse(part), formObject(fd))), fd);
}

export async function postChecksAction(postId: string): Promise<QuietResult<PublishChecks>> {
  return quietAction("post checks", async (db) => {
    const c = await postChecks(db, idOf(postId));
    return c ? { ok: true, value: c } : { ok: false, errors: { _: "Artiklit ei leitud." } };
  });
}

export async function setPostStatusAction(postId: string, status: ContentStatus): Promise<ActionResult> {
  return adminAction("set post status", async (db) => toResult(await setPostStatus(db, idOf(postId), z.enum(["draft", "published", "archived"]).parse(status))));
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
