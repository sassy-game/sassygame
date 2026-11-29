import { redirect } from "next/navigation";
import { adminPage } from "../../_lib/guard";

/** A code opens in its row in the list (docs/design/admin.md 6.8); old links land there. */
export default async function CodePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/codes/${id}`))) return null;
  redirect(`/admin/codes#kood-${encodeURIComponent(id)}`);
}
