import { AdminForm } from "@/components/admin/admin-form";
import { CoverUpload } from "@/components/admin/cover-upload";
import { I18nInput, MultiCheck, SelectInput, TextInput } from "@/components/admin/fields";
import { ui } from "@/components/admin/ui";
import { tallinnDateString } from "@/domain/admin/form";
import type { Post } from "@/domain/admin/posts";
import { pick, type I18n } from "@/i18n/field";
import { savePostAction } from "../_actions/content";

const STATUS_NOTE: Record<string, string> = { draft: " (mustand)", archived: " (arhiivis)", published: "" };

export function PostForm({ post, packs }: { post: Post | null; packs: { id: string; slug: string; title: I18n; status: string }[] }) {
  return (
    <AdminForm autosave={!!post} action={savePostAction.bind(null, post?.id ?? null)} langSwitch submitLabel={post ? "Salvesta artikkel" : "Loo artikkel"}>
      <div className={ui.grid}>
        <TextInput saveOnBlur name="slug" label="Slug (aadress)" defaultValue={post?.slug} required prefix="/journal/" />
        <SelectInput
          name="status"
          label="Olek"
          options={[
            { value: "draft", label: "Mustand (peidus)" },
            { value: "published", label: "Avaldatud" },
            { value: "archived", label: "Arhiivis (peidus)" },
          ]}
          defaultValue={post?.status ?? "draft"}
        />
        <TextInput
          name="publishedOn"
          type="date"
          label="Avaldamise kuupäev"
          defaultValue={tallinnDateString(post?.publishedAt)}
          hint="Tühi: esimesel avaldamisel tänane kuupäev."
        />
        <TextInput name="authorName" label="Autor" defaultValue={post?.authorName} maxLength={80} />
      </div>
      <I18nInput name="title" label="Pealkiri" defaultValue={post?.title} required maxLength={160} />
      <I18nInput name="excerpt" label="Lühitutvustus" defaultValue={post?.excerpt} multiline rows={2} maxLength={400} hint="Näidatakse ajakirja nimekirjas." />
      <I18nInput
        name="body"
        label="Tekst"
        defaultValue={post?.body}
        multiline
        rows={14}
        hint={
          <>
            Lihttekst. Tühi rida lõikude vahel; rida, mis algab <span className={ui.code}>## </span>, on vahepealkiri.
          </>
        }
      />
      <CoverUpload defaultValue={post?.coverKey ?? null} wide />
      <MultiCheck
        name="relatedPackIds"
        label="Seotud pakid (artikli lõpus)"
        options={packs.map((p) => ({ value: p.id, label: `${pick(p.title, "et") || p.slug}${STATUS_NOTE[p.status] ?? ""}` }))}
        defaultValues={post?.relatedPackIds ?? []}
      />
    </AdminForm>
  );
}
