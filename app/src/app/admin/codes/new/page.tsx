import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { creatorOptions } from "@/domain/admin/creators";
import { PageHead } from "@/components/admin/ui";
import { adminPage } from "../../_lib/guard";
import { CodeForm } from "../code-form";

export const metadata: Metadata = { title: "Uus sooduskood" };

export default async function NewCodePage() {
  if (!(await adminPage("/admin/codes/new"))) return null;
  const creators = await creatorOptions(getDb());
  return (
    <>
      <PageHead title="Uus sooduskood" crumb={{ href: "/admin/codes", label: "Sooduskoodid" }} />
      <div className="sg-panel">
        <CodeForm code={null} creators={creators} />
      </div>
    </>
  );
}
