import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { createDraftPost } from "@/domain/admin/posts";
import { adminPage } from "../../_lib/guard";

/** "+ Uus artikkel" as a plain link: the draft is made at once and its editor opens. */
export default async function NewPostPage() {
  if (!(await adminPage("/admin/posts/new"))) return null;
  const { id } = await createDraftPost(getDb());
  redirect(`/admin/posts/${id}`);
}
