import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { fmtDateTime } from "@/domain/admin/form";
import { getPage, isPageKey, PAGE_LABEL } from "@/domain/admin/pages";
import { AdminForm, ExplicitSaveButton } from "@/components/admin/admin-form";
import { I18nInput } from "@/components/admin/fields";
import { HeadingTool } from "@/components/admin/text-tools";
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
      <div className="sg-panel" data-editor>
        {/* Text changes save themselves and keep the version; only the button raises it (a material change). */}
        <AdminForm
          autosave
          action={savePageAction.bind(null, key)}
          langSwitch
          extra={
            <ExplicitSaveButton
              name="material"
              confirm="Küsida kõigilt uuesti nõusolekut?"
              confirmBody={`Versioon tõuseb (${(page?.version ?? 1) + 1}) ja inimesed nõustuvad uue versiooniga järgmisel sisselogimisel.`}
              confirmLabel="Jah, küsi uuesti"
            >
              Oluline muudatus: küsi uuesti nõusolekut
            </ExplicitSaveButton>
          }
        >
          <I18nInput name="title" label="Pealkiri" defaultValue={page?.title} required maxLength={160} />
          <I18nInput
            name="body"
            label="Tekst"
            defaultValue={page?.body}
            required
            multiline
            rows={18}
            tools={<HeadingTool name="body" />}
            hint={
              <>
                Tühi rida alustab uue lõigu. Vahepealkirjaks vii kursor reale ja vajuta „Vahepealkiri“.
              </>
            }
          />
          <p className={ui.hint}>
            Muudatused salvestuvad ise. Kui muutsid seda, millega inimesed on nõustunud, vajuta all „Oluline muudatus“: siis küsitakse
            kõigilt järgmisel sisselogimisel uuesti nõusolekut. Kirjavea parandus pole oluline muudatus.
          </p>
        </AdminForm>
      </div>
    </>
  );
}
