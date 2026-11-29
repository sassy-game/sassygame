import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDate } from "@/domain/admin/form";
import { deleteEmptyDraftPosts, listPosts } from "@/domain/admin/posts";
import { ActionButton } from "@/components/admin/admin-form";
import { Empty, Langs, PageHead, StatusBadge, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { createDraftPostAction } from "../_actions/content";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Ajakiri" };

export default async function PostsPage() {
  if (!(await adminPage("/admin/posts"))) return null;
  const db = getDb();
  // drafts opened by "+ Uus artikkel" and left empty go away after an hour
  await deleteEmptyDraftPosts(db);
  const posts = await listPosts(db);
  return (
    <>
      <PageHead title="Ajakiri">
        <ActionButton action={createDraftPostAction} variant="primary">
          + Uus artikkel
        </ActionButton>
      </PageHead>
      <div className={ui.tableWrap}>
        {posts.length ? (
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Pealkiri</th>
                <th>Olek</th>
                <th>Avaldatud</th>
                <th>Autor</th>
                <th className={ui.num}>Pakke</th>
                <th>Keeled</th>
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/admin/posts/${p.id}`} style={{ fontWeight: 600 }}>
                      {pick(p.title, "et") || "Nimetu artikkel"}
                    </Link>
                    <div className={`${ui.small} ${ui.faint} ${ui.mono}`}>{p.slug}</div>
                  </td>
                  <td>
                    <StatusBadge status={p.status} />
                  </td>
                  <td className={ui.nowrap}>{fmtDate(p.publishedAt)}</td>
                  <td>{p.authorName ?? "–"}</td>
                  <td className={ui.num}>{p.relatedPackIds.length}</td>
                  <td>
                    <Langs values={[p.title, p.body]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>Artikleid veel pole.</Empty>
        )}
      </div>
    </>
  );
}
