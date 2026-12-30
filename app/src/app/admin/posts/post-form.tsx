import { AdminForm } from "@/components/admin/admin-form";
import { ui } from "@/components/admin/ui";
import { CoverUpload } from "@/components/admin/cover-upload";
import { I18nInput, LockedField, MultiCheck, TextInput } from "@/components/admin/fields";
import { TextPreview } from "@/components/admin/text-preview";
import { TextTools } from "@/components/admin/text-tools";
import { postPhoto } from "@/components/photo/photos";
import { tallinnDateString } from "@/domain/admin/form";
import { POST_DRAFT_PREFIX, type Post } from "@/domain/admin/posts";
import { pick, type I18n } from "@/i18n/field";
import { savePostPartAction } from "../_actions/content";

// The article editor's three forms (docs/design/admin.md 6.6): the writing column, the inspector's details, the address.
// Each saves itself and only its own fields.

const STATUS_NOTE: Record<string, string> = { draft: " (mustand)", archived: " (arhiivis)", published: "" };

/** Under the article's and a legal page's text: what the tools do, in plain words. */
export const BODY_HINT =
  "Tühi rida alustab uue lõigu. Vali sõnad ja vajuta ülal nuppu: B teeb need paksuks, I kaldu, kett lisab lingi. H, täpid ja joon muudavad terve rea vahepealkirjaks, loendiks või tsitaadiks. Eelvaade näitab, kuidas lugeja seda näeb.";

/** Pealkiri, Lühitutvustus, Tekst. */
export function PostTexts({ post }: { post: Post }) {
  return (
    <AdminForm autosave action={savePostPartAction.bind(null, post.id, "texts")} langSwitch>
      <div className={ui.writeSplit}>
        <div className={ui.writeFields}>
          <I18nInput name="title" label="Pealkiri" defaultValue={post.title} required maxLength={160} autoFocus={!post.title.et} />
          <I18nInput name="excerpt" label="Lühitutvustus" defaultValue={post.excerpt} multiline rows={2} maxLength={400} hint="Näidatakse blogi nimekirjas." />
          <I18nInput name="body" label="Tekst" defaultValue={post.body} multiline rows={18} tools={<TextTools name="body" />} hint={BODY_HINT} />
        </div>
        <TextPreview names={{ title: "title", lead: "excerpt", body: "body" }} />
      </div>
    </AdminForm>
  );
}

/** The inspector: date, author, cover, related packs. */
export function PostMeta({ post, packs }: { post: Post; packs: { id: string; slug: string; title: I18n; status: string }[] }) {
  return (
    <AdminForm autosave action={savePostPartAction.bind(null, post.id, "meta")}>
      <TextInput
        name="publishedOn"
        type="date"
        label="Avaldamise kuupäev"
        defaultValue={tallinnDateString(post.publishedAt)}
        hint="Tühi: esimesel avaldamisel tänane. Tulevane kuupäev: ilmub sel päeval."
      />
      <TextInput name="authorName" label="Autor" defaultValue={post.authorName} maxLength={80} />
      <CoverUpload defaultValue={post.coverKey} wide ready={{ photo: postPhoto(post.slug), hint: "See pilt on artikli alguses, enne pealkirja." }} />
      <MultiCheck
        name="relatedPackIds"
        label="Seotud pakid (artikli lõpus, kuni 12)"
        options={packs.map((p) => ({ value: p.id, label: `${pick(p.title, "et") || p.slug}${STATUS_NOTE[p.status] ?? ""}` }))}
        defaultValues={post.relatedPackIds}
      />
    </AdminForm>
  );
}

/** The address: follows the Estonian title while the article is a draft; locked while it is out. */
export function PostAddress({ post }: { post: Post }) {
  return (
    // keyed by the address: when the title moves it, the field shows the new one after the page refreshes
    <AdminForm key={post.slug} autosave action={savePostPartAction.bind(null, post.id, "address")}>
      {post.status === "published" ? (
        <LockedField
          name="slug"
          label="Aadress"
          prefix="/journal/"
          defaultValue={post.slug}
          unlockLabel="Muuda"
          question="Muuta aadressi?"
          questionBody="Vana aadress lakkab töötamast: jagatud lingid viivad tühjale lehele."
        />
      ) : (
        <TextInput
          saveOnBlur
          name="slug"
          label="Aadress"
          defaultValue={post.slug}
          prefix="/journal/"
          hint={post.slug.startsWith(POST_DRAFT_PREFIX) ? "Tekib pealkirjast." : "Tuleb pealkirjast, kuni muudad seda käsitsi."}
        />
      )}
    </AdminForm>
  );
}
