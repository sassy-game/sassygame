import { redirect } from "next/navigation";
import { adminPage } from "../../_lib/guard";

/** "+ Uus kood" is a row at the top of the list (docs/design/admin.md 2.3); old links open it there. */
export default async function NewCodePage() {
  if (!(await adminPage("/admin/codes/new"))) return null;
  redirect("/admin/codes#uus");
}
