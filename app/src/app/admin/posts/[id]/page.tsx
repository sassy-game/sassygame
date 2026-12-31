import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { fmtDate } from "@/domain/admin/form";
import { packOptions } from "@/domain/admin/packs";
import { getPost } from "@/domain/admin/posts";
import { ActionButton } from "@/components/admin/admin-form";
import { EditorPhone } from "@/components/admin/editor-phone";
import { Inspector, InspectorSection, InspectorToggle } from "@/components/admin/inspector";
import { StatusButton } from "@/components/admin/publish";
import { Badge, PageHead, StatusBadge, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { deletePostAction, postChecksAction, setPostStatusAction } from "../../_actions/content";
import { adminPage } from "../../_lib/guard";
import { PostAddress, PostMeta, PostTexts } from "../post-form";

export const metadata: Metadata = { title: "Artikkel" };

/** Words, and minutes of reading at about 200 words a minute. */
function reading(text: string | undefined) {
  const words = (text ?? "").split(/\s+/).filter(Boolean).length;
  return { words, minutes: Math.max(1, Math.round(words / 200)) };
}

// The article editor (docs/design/admin.md 6.6): the writing column, the details in the inspector, one status button.
// On a phone (phone-pass 3.10, 3.13): the status tag and the facts under the top bar, the view link, the settings and
// publishing in the top bar's "…", one language switch for the whole form, no tab bar.

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/posts/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [post, packs] = await Promise.all([getPost(db, id), packOptions(db)]);
  if (!post) notFound();
  const title = pick(post.title, "et") || "Nimetu artikkel";
  const { words, minutes } = reading(post.body.et);
  // eslint-disable-next-line react-hooks/purity -- a server component renders once per request
  const scheduled = post.status === "published" && !!post.publishedAt && post.publishedAt.getTime() > Date.now();
  const checks = postChecksAction.bind(null, post.id);
  const setStatus = setPostStatusAction.bind(null, post.id);
  const facts = words ? `${words} sõna · ${minutes} min lugemist` : "Tekst on tühi";

  return (
    <>
      <PageHead
        title={title}
        crumb={{ href: "/admin/posts", label: "Blogi" }}
        badge={<span className={ui.wideOnly}>{scheduled ? <Badge tone="info">Ajastatud {fmtDate(post.publishedAt)}</Badge> : <StatusBadge status={post.status} />}</span>}
      >
        <span className={`${ui.headFacts} ${ui.wideOnly}`}>{facts}</span>
        <span className={ui.wideOnly}>
          <InspectorToggle />
        </span>
        {post.status === "published" ? (
          <a className={`sg-btn sg-btn--ghost ${ui.wideOnly}`} href={`/et/journal/${post.slug}`} target="_blank" rel="noreferrer">
            Vaata ↗
          </a>
        ) : null}
        <span className={ui.wideOnly}>
          <StatusButton what="post" status={post.status} checks={checks} setStatus={setStatus} />
        </span>
      </PageHead>

      <EditorPhone
        what="post"
        status={post.status}
        tag={scheduled ? `Ajastatud ${fmtDate(post.publishedAt)}` : undefined}
        facts={facts}
        checks={checks}
        setStatus={setStatus}
        links={post.status === "published" ? [{ href: `/et/journal/${post.slug}`, label: "Vaata" }] : []}
        menuLabel="Artikli menüü: seaded, avaldamine"
        settings
      />

      <div className={ui.editor} data-editor>
        <div className={ui.editorMain}>
          <div className={`sg-panel ${ui.writing}`}>
            <PostTexts post={post} />
          </div>
        </div>
        <Inspector>
          <InspectorSection title="Avaldamine">
            <PostMeta post={post} packs={packs} />
          </InspectorSection>
          <InspectorSection title="Aadress">
            <PostAddress post={post} />
          </InspectorSection>
          <InspectorSection title="Kustuta artikkel">
            <p className={ui.hint}>Seda ei saa tagasi võtta.</p>
            <ActionButton action={deletePostAction.bind(null, post.id)} variant="danger" confirm={`Kustutada artikkel „${title}“ jäädavalt?`}>
              Kustuta jäädavalt
            </ActionButton>
          </InspectorSection>
        </Inspector>
      </div>
    </>
  );
}
