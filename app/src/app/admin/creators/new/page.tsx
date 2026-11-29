import { redirect } from "next/navigation";
import { adminPage } from "../../_lib/guard";

/** "+ Uus looja" is a row at the top of the list (docs/design/admin.md 2.3); old links open it there. */
export default async function NewCreatorPage() {
  if (!(await adminPage("/admin/creators/new"))) return null;
  redirect("/admin/creators#uus");
}
