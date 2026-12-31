import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getUser } from "@/domain/admin/users";
import { adminPage } from "../../_lib/guard";

/** An account opens in its row in the list (docs/design/admin.md 6.11); old links land there. The address carries the account's id, never its e-mail. */
export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/users/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await getUser(getDb(), id);
  if (!user) notFound();
  redirect(`/admin/users?konto=${id}#konto-${id}`);
}
