import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDate } from "@/domain/admin/form";
import { deleteEmptyDraftPosts, listPosts, type Post } from "@/domain/admin/posts";
import { ActionButton } from "@/components/admin/admin-form";
import { ListSearch } from "@/components/admin/list-search";
import { Icon } from "@/components/admin/icons";
import { FilterChips, RowList, withParams } from "@/components/admin/lists";
import { Photo } from "@/components/photo/photo";
import { postPhoto } from "@/components/photo/photos";
import { BarAction } from "@/components/admin/shell";
import { Badge, Empty, Langs, PageHead, StatusBadge, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { mediaUrl } from "@/server/media-url";
import { createDraftPostAction } from "../_actions/content";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Blogi" };

// Blogi: one list, newest first. A row click opens the editor. Chips by state (a published article with a future
// date is "Ajastatud"), search by title, author or address.

const COLS = "minmax(200px, 2.4fr) minmax(100px, 1fr) 96px 64px 84px 120px";
const COLS_MID = "minmax(180px, 2fr) 96px 64px 120px";
const STATES = ["draft", "scheduled", "published", "archived"] as const;
type State = (typeof STATES)[number];
const STATE_LABEL: Record<State, string> = { draft: "Mustand", scheduled: "Ajastatud", published: "Avaldatud", archived: "Arhiivis" };

const stateOf = (p: Post, now: number): State =>
  p.status === "published" && p.publishedAt && p.publishedAt.getTime() > now ? "scheduled" : p.status;

export default async function PostsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/posts"))) return null;
  const sp = await searchParams;
  const status = STATES.find((s) => s === sp.status) ?? null;
  const db = getDb();
  // drafts opened by "+ Uus artikkel" and left empty go away after an hour
  await deleteEmptyDraftPosts(db);
  const now = new Date().getTime();
  const all = (await listPosts(db)).map((p) => ({ post: p, state: stateOf(p, now) }));
  const shown = status ? all.filter((r) => r.state === status) : all;

  return (
    <>
      <PageHead title="Blogi" lead="Saidi blogi „The Sassy Talk“ artiklid. Vajuta artiklile, et seda muuta; uus artikkel jääb mustandiks, kuni vajutad „Avalda“.">
        <span className={ui.wideOnly}>
          <ActionButton action={createDraftPostAction} variant="primary">
            + Uus artikkel
          </ActionButton>
        </span>
        <BarAction>
          <ActionButton action={createDraftPostAction} variant="bar" title="Uus artikkel">
            <Icon name="plus" size={22} />
          </ActionButton>
        </BarAction>
      </PageHead>

      {all.length ? (
        <div className={ui.toolbar}>
          <FilterChips
            label="Olek"
            current={status}
            href={(v) => withParams("/admin/posts", { status: v })}
            chips={[{ value: null, label: "Kõik", count: all.length }, ...STATES.map((s) => ({ value: s, label: STATE_LABEL[s], count: all.filter((r) => r.state === s).length }))]}
          />
          <ListSearch listId="posts" label="Otsi pealkirja, autori või aadressi järgi" clearHref={status ? "/admin/posts" : undefined} />
        </div>
      ) : null}

      {shown.length ? (
        <RowList
          id="posts"
          cols={COLS}
          colsMid={COLS_MID}
          head={
            <>
              <span>Artikkel</span>
              <span data-wide>Autor</span>
              <span>Avaldatud</span>
              <span className={ui.num}>Pakke</span>
              <span data-wide>Keeled</span>
              <span>Olek</span>
            </>
          }
        >
          {shown.map(({ post: p, state }) => {
            const title = pick(p.title, "et") || "Nimetu artikkel";
            return (
              <div key={p.id} className={ui.rowItem} data-search={`${pick(p.title, "et")} ${pick(p.title, "en")} ${pick(p.title, "ru")} ${p.authorName ?? ""} ${p.slug}`.toLowerCase()}>
                <div className={ui.rowLine}>
                  <span data-main className={ui.thumbCell}>
                    {/* its own picture, or the ready photo the site shows until it has one */}
                    <Photo photo={p.coverKey ? { src: mediaUrl(p.coverKey) } : postPhoto(p.slug)} className={`${ui.thumb} ${ui.cardThumb}`} sizes="40px" />
                    <span style={{ minWidth: 0 }}>
                      <Link href={`/admin/posts/${p.id}`} className={ui.rowLink}>
                        {title}
                      </Link>
                      <span className={`${ui.rowSub} ${ui.mono} ${ui.clip} ${ui.wideOnly}`}>/journal/{p.slug}</span>
                    </span>
                  </span>
                  <span data-wide className={`${ui.small} ${ui.clip}`}>
                    {p.authorName ?? <span className={ui.faint}>–</span>}
                  </span>
                  <span data-detail={p.publishedAt ? "" : undefined} className={`${ui.small} ${ui.nowrap}`}>
                    {p.publishedAt ? fmtDate(p.publishedAt) : <span className={ui.faint}>–</span>}
                  </span>
                  <span data-detail={p.relatedPackIds.length ? "" : undefined} className={ui.num} data-label="pakki">
                    {p.relatedPackIds.length}
                  </span>
                  <span data-wide>
                    <Langs values={[p.title, p.body]} />
                  </span>
                  <span data-tag>{state === "scheduled" ? <Badge tone="info">Ajastatud</Badge> : <StatusBadge status={p.status} />}</span>
                </div>
              </div>
            );
          })}
        </RowList>
      ) : (
        <Empty>
          {status ? (
            <>
              Olekuga „{STATE_LABEL[status]}“ artikleid pole. <Link href="/admin/posts">Näita kõiki</Link>
            </>
          ) : (
            "Artikleid veel pole. „+ Uus artikkel“ alustab esimest."
          )}
        </Empty>
      )}
    </>
  );
}
