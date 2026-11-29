import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { packOptions } from "@/domain/admin/packs";
import { getPost } from "@/domain/admin/posts";
import { ActionButton } from "@/components/admin/admin-form";
import { PageHead, StatusBadge, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { deletePostAction } from "../../_actions/content";
import { adminPage } from "../../_lib/guard";
import { PostForm } from "../post-form";

export const metadata: Metadata = { title: "Artikkel" };

export default async function PostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/posts/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [post, packs] = await Promise.all([getPost(db, id), packOptions(db)]);
  if (!post) notFound();
  return (
    <>
      <PageHead title={pick(post.title, "et") || post.slug} crumb={{ href: "/admin/posts", label: "Ajakiri" }} badge={<StatusBadge status={post.status} />}>
        <a className="sg-btn sg-btn--ghost" href={`/et/journal/${post.slug}`} target="_blank" rel="noreferrer">
          Vaata ↗
        </a>
      </PageHead>
      <div className="sg-panel">
        <PostForm post={post} packs={packs} />
      </div>
      <section className={ui.section}>
        <ActionButton action={deletePostAction.bind(null, post.id)} variant="danger" confirm="Kustutada see artikkel jäädavalt?">
          Kustuta artikkel
        </ActionButton>
      </section>
    </>
  );
}
