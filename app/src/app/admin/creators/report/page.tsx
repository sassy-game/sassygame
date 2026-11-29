import { redirect } from "next/navigation";
import { withParams } from "@/components/admin/lists";
import { adminPage } from "../../_lib/guard";

/** The sales report sits under the creators list (docs/design/admin.md 6.9); old links land there. */
export default async function ReportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/creators/report"))) return null;
  const sp = await searchParams;
  redirect(`${withParams("/admin/creators", { month: typeof sp.month === "string" ? sp.month : null })}#aruanne`);
}
