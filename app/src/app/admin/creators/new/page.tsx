import type { Metadata } from "next";
import { PageHead } from "@/components/admin/ui";
import { adminPage } from "../../_lib/guard";
import { CreatorForm } from "../creator-form";

export const metadata: Metadata = { title: "Uus looja" };

export default async function NewCreatorPage() {
  if (!(await adminPage("/admin/creators/new"))) return null;
  return (
    <>
      <PageHead title="Uus looja" crumb={{ href: "/admin/creators", label: "Loojad" }} />
      <div className="sg-panel">
        <CreatorForm creator={null} />
      </div>
    </>
  );
}
