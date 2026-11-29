import { redirect } from "next/navigation";
import { adminPage } from "../../_lib/guard";

/** A creator opens in its row in the list (docs/design/admin.md 6.9); old links land there. */
export default async function CreatorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/creators/${id}`))) return null;
  redirect(`/admin/creators#looja-${encodeURIComponent(id)}`);
}
