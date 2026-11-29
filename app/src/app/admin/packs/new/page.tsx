import type { Metadata } from "next";
import { KindChoices } from "@/components/admin/kind-picker";
import { PageHead, ui } from "@/components/admin/ui";
import { adminPage } from "../../_lib/guard";

export const metadata: Metadata = { title: "Uus pakk" };

/** "+ Uus pakk" opened as a page (a link, or without scripts): the same choice of kind as the dialog. */
export default async function NewPackPage() {
  if (!(await adminPage("/admin/packs/new"))) return null;
  return (
    <>
      <PageHead title="Uus pakk" crumb={{ href: "/admin/packs", label: "Pakid" }} />
      <p className={ui.hint} style={{ marginBottom: "0.8rem" }}>
        Vali tüüp: pakk tekib mustandina ja avaneb kohe. Poes näeb seda alles pärast avaldamist.
      </p>
      <KindChoices />
    </>
  );
}
