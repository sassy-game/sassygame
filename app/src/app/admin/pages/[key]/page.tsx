import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { fmtDateTime } from "@/domain/admin/form";
import { getPage, isPageKey, PAGE_LABEL } from "@/domain/admin/pages";
import { AdminForm } from "@/components/admin/admin-form";
import { CheckInput, I18nInput } from "@/components/admin/fields";
import { PageHead, ui } from "@/components/admin/ui";
import { savePageAction } from "../../_actions/content";
import { adminPage } from "../../_lib/guard";

export const metadata: Metadata = { title: "Leht" };

export default async function PageEditor({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!(await adminPage(`/admin/pages/${key}`))) return null;
  if (!isPageKey(key)) notFound();
  const page = await getPage(getDb(), key);
  return (
    <>
      <PageHead title={PAGE_LABEL[key]} crumb={{ href: "/admin/pages", label: "Lehed" }}>
        <span className={`${ui.small} ${ui.muted}`}>
          {page ? `Versioon ${page.version} · muudetud ${fmtDateTime(page.updatedAt)}` : "Lehte pole veel loodud"}
        </span>
        <a className="sg-btn sg-btn--ghost" href={`/et/legal/${key}`} target="_blank" rel="noreferrer">
          Vaata ↗
        </a>
      </PageHead>
      <div className="sg-panel">
        {/* reset: after a save the fields start again from what was saved, so "material change" is never ticked twice */}
        <AdminForm action={savePageAction.bind(null, key)} langSwitch reset>
          <I18nInput name="title" label="Pealkiri" defaultValue={page?.title} required maxLength={160} />
          <I18nInput
            name="body"
            label="Tekst"
            defaultValue={page?.body}
            required
            multiline
            rows={18}
            hint={
              <>
                Lihttekst. Tühi rida lõikude vahel; rida, mis algab <span className={ui.code}>## </span>, on vahepealkiri.
              </>
            }
          />
          <CheckInput
            name="material"
            label="Materiaalne muudatus (tõstab versiooni)"
            hint="Märgi, kui muutus sisuliselt see, millega inimesed nõustusid. Kirjavigade parandus ei ole materiaalne muudatus."
          />
        </AdminForm>
      </div>
    </>
  );
}
