import type { Metadata } from "next";
import { PageHead, ui } from "@/components/admin/ui";
import { adminPage } from "../../_lib/guard";
import { PackForm } from "../pack-form";

export const metadata: Metadata = { title: "Uus pakk" };

export default async function NewPackPage() {
  if (!(await adminPage("/admin/packs/new"))) return null;
  return (
    <>
      <PageHead title="Uus pakk" crumb={{ href: "/admin/packs", label: "Pakid" }} />
      <div className="sg-panel">
        <PackForm pack={null} />
      </div>
      <p className={ui.hint} style={{ marginTop: "0.8rem" }}>
        Kaardid või stsenaariumid lisad pärast paki loomist.
      </p>
    </>
  );
}
