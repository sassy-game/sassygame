import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { deleteEmptyDraftPacks, listPacks, packFilterSchema } from "@/domain/admin/packs";
import { WORLDS } from "@/domain/game-kinds";
import { Icon } from "@/components/admin/icons";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { InlineSwitch } from "@/components/admin/inline-switch";
import { NewPackButton } from "@/components/admin/kind-picker";
import { ListSearch } from "@/components/admin/list-search";
import { ChipRow, FilterChips, RowList, withParams } from "@/components/admin/lists";
import { SortRows } from "@/components/admin/sort-rows";
import { BarAction } from "@/components/admin/shell";
import { Badge, CONTENT_STATUS_LABEL, Empty, euro, Langs, Meters, PageHead, StatusBadge, ui } from "@/components/admin/ui";
import { pick, type I18n } from "@/i18n/field";
import { deletePackAction, movePackOntoAction, packChecksAction, setPackFeaturedAction, setPackStatusAction } from "../_actions/packs";
import { adminPage } from "../_lib/guard";
import { cardCoverage, textCoverage } from "./coverage";
import { KIND_LABEL, WORLD_LABEL } from "./labels";
import { PackRowMenu } from "./pack-row-menu";
import { RatingShort } from "@/components/admin/rating";
import { packScores } from "@/domain/ratings";

export const metadata: Metadata = { title: "Pakid" };

// Pakid (docs/design/admin.md 6.2): one list in store order. Drag the handle (or Alt+↑/↓) to change the order, a row
// click opens the editor, "Esile" switches in the row, the row menu has the rest. Filters by world and status, search
// by title or address.

const COLS = "28px minmax(180px, 2fr) minmax(100px, 1fr) 84px 84px 72px 64px 104px 44px";
const COLS_MID = "28px minmax(160px, 2fr) 84px 72px 64px 104px 44px";
const STATUSES = ["draft", "published", "archived"] as const;
const NO_DELETE = "Pakk on kellegi kontol või tellimuses, seda ei saa kustutada. Peida see poest: kes selle sai, näeb seda edasi.";

export default async function PacksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/packs"))) return null;
  const sp = await searchParams;
  const filter = packFilterSchema.parse({ world: sp.world, kind: sp.kind, status: sp.status });
  const db = getDb();
  // empty drafts left behind an hour ago go before the list is read (docs/design/admin.md 2.3)
  await deleteEmptyDraftPacks(db);
  const [all, coverage, scores] = await Promise.all([listPacks(db), cardCoverage(db), packScores(db)]);
  const rows = all.filter(
    ({ pack }) => (!filter.world || pack.world === filter.world) && (!filter.kind || pack.kind === filter.kind) && (!filter.status || pack.status === filter.status),
  );
  const filtered = !!(filter.world || filter.kind || filter.status);
  const href = (over: { world?: string | null; status?: string | null }) =>
    withParams("/admin/packs", {
      world: over.world === undefined ? filter.world : over.world,
      kind: filter.kind,
      status: over.status === undefined ? filter.status : over.status,
    });
  // counts for one group are taken within the other group's choice
  const inWorld = all.filter(({ pack }) => !filter.world || pack.world === filter.world);
  const inStatus = all.filter(({ pack }) => !filter.status || pack.status === filter.status);

  return (
    <>
      <PageHead title="Pakid" lead="Kõik mängupakid, samas järjekorras nagu poes. Vajuta pakile, et muuta selle kaarte, hinda ja pilti. ★ näitab, mitu tärni mängijad pakile keskmiselt andsid. „Kolm maailma“ on kolme paki pakkumine: selle hind ja valik.">
        <Link href="/admin/packs/bundle" className="sg-btn sg-btn--quiet">
          Kolm maailma
        </Link>
        <span className={ui.wideOnly}>
          <NewPackButton />
        </span>
        <BarAction>
          <NewPackButton look="bar" />
        </BarAction>
      </PageHead>

      <div className={ui.toolbar}>
        <ChipRow>
          <FilterChips
            label="Maailm"
            current={filter.world ?? null}
            href={(v) => href({ world: v })}
            chips={[{ value: null, label: "Kõik maailmad", count: inStatus.length }, ...WORLDS.map((w) => ({ value: w, label: WORLD_LABEL[w], count: inStatus.filter((r) => r.pack.world === w).length }))]}
          />
          <FilterChips
            label="Olek"
            first
            current={filter.status ?? null}
            href={(v) => href({ status: v })}
            chips={[{ value: null, label: "Kõik", count: inWorld.length }, ...STATUSES.map((s) => ({ value: s, label: CONTENT_STATUS_LABEL[s], count: inWorld.filter((r) => r.pack.status === s).length }))]}
          />
        </ChipRow>
        {all.length ? <ListSearch listId="packs" label="Otsi pealkirja või aadressi järgi" clearHref={filtered ? "/admin/packs" : undefined} /> : null}
      </div>

      {rows.length ? (
        <>
          <RowList
            id="packs"
            cols={COLS}
            colsMid={COLS_MID}
            head={
              <>
                <span />
                <span>Pakk</span>
                <span data-wide>Maailm · tüüp</span>
                <span className={ui.num}>Sisu</span>
                <span data-wide>Keeled</span>
                <span className={ui.num}>Hind</span>
                <span>Esile</span>
                <span>Olek</span>
                <span />
              </>
            }
          >
            {rows.map(({ pack, cardCount, scenarioCount, inUse }, i) => {
              const title = pick(pack.title, "et") || "Nimetu pakk";
              const content = pack.kind === "scenarios" ? `${scenarioCount} stsen.` : `${cardCount} kaarti`;
              const price = pack.priceCents === 0 ? "tasuta" : euro(pack.priceCents);
              const cards = coverage.get(pack.id);
              return (
                <div
                  key={pack.id}
                  className={ui.rowItem}
                  data-sort-id={pack.id}
                  data-search={`${pick(pack.title, "et")} ${pick(pack.title, "en")} ${pick(pack.title, "ru")} ${pack.slug}`.toLowerCase()}
                >
                  <div className={ui.rowLine}>
                    <span data-grip className={ui.grip} title="Lohista, et liigutada" aria-hidden="true">
                      <Icon name="grip" size={16} />
                    </span>
                    <span data-main className={ui.thumbCell}>
                      {/* the photo the store shows: its own cover, or a ready photo until it has one */}
                      <Photo photo={packPhoto(pack)} className={`${ui.thumb} ${ui.cardThumb}`} sizes="40px" />
                      <span style={{ minWidth: 0 }}>
                        <Link href={`/admin/packs/${pack.id}`} className={ui.rowLink} aria-describedby="packs-sort-help">
                          {title}
                        </Link>
                        <span className={`${ui.rowSub} ${ui.mono} ${ui.clip} ${ui.wideOnly}`}>/{pack.slug}</span>
                        {/* a phone: one line of facts and the three translation meters (phone-pass 3.5) */}
                        <span className={`${ui.rowSub} ${ui.phoneOnly}`}>
                          {WORLD_LABEL[pack.world]}, {content}, {price}
                          <RatingShort score={scores.get(pack.id)} />
                        </span>
                        <span className={ui.phoneOnly}>
                          {cards ? <Meters done={cards} total={cards.total} /> : <Meters {...meterTexts(pack)} unit="paki tekstid" />}
                        </span>
                      </span>
                    </span>
                    <span data-wide className={`${ui.small} ${ui.clip}`}>
                      <span className={ui.muted}>{WORLD_LABEL[pack.world]}</span>
                      {KIND_LABEL[pack.kind] !== WORLD_LABEL[pack.world] ? ` · ${KIND_LABEL[pack.kind]}` : null}
                    </span>
                    <span className={`${ui.num} ${ui.small}`}>
                      {content}
                      <RatingShort score={scores.get(pack.id)} />
                    </span>
                    <span data-wide>
                      <Langs values={[pack.title, pack.tagline, pack.description]} />
                    </span>
                    <span className={`${ui.num} ${ui.small}`}>{pack.priceCents === 0 ? <Badge tone="info">Tasuta</Badge> : euro(pack.priceCents)}</span>
                    <span>
                      <InlineSwitch checked={pack.featured} label={`${title}: esile`} action={setPackFeaturedAction.bind(null, pack.id)} />
                    </span>
                    <span data-tag>
                      <StatusBadge status={pack.status} />
                    </span>
                    <span data-menu>
                      <PackRowMenu
                        title={title}
                        status={pack.status}
                        previewHref={`/et/play/${pack.slug}`}
                        storeHref={pack.status === "published" ? `/et/packs/${pack.slug}` : null}
                        deleteBlocked={inUse ? NO_DELETE : null}
                        checks={packChecksAction.bind(null, pack.id)}
                        setStatus={setPackStatusAction.bind(null, pack.id)}
                        remove={deletePackAction.bind(null, pack.id, false)}
                        moveUp={i > 0 ? movePackOntoAction.bind(null, pack.id, rows[i - 1].pack.id) : null}
                        moveDown={i < rows.length - 1 ? movePackOntoAction.bind(null, pack.id, rows[i + 1].pack.id) : null}
                      />
                    </span>
                  </div>
                </div>
              );
            })}
          </RowList>
          <SortRows listId="packs" move={movePackOntoAction} label="Pakid" />
          <p className={ui.hint} style={{ marginTop: "0.6rem" }}>
            Järjekorra muutmiseks <span className={ui.wideOnly}>lohista pakki täppidest üles või alla</span>
            <span className={ui.phoneOnly}>vajuta paki kolmele täpile ja siis „Liiguta üles“ või „Liiguta alla“</span>. Esile tõstetud pakid tulevad poes ette.
          </p>
        </>
      ) : (
        <Empty>
          {filtered ? (
            <>
              Selle valikuga pakke pole. <Link href="/admin/packs">Tühista filter</Link>
            </>
          ) : (
            "Pakke veel pole. „Uus pakk“ teeb esimese."
          )}
        </Empty>
      )}
    </>
  );
}

/** A pack without cards (scenarios): its title, tagline and description stand in for the meters. */
function meterTexts(pack: { title: I18n; tagline: I18n; description: I18n }) {
  const c = textCoverage([pack.title, pack.tagline, pack.description]);
  return { done: c, total: c.total };
}
