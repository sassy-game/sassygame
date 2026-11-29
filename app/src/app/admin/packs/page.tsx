import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { deleteEmptyDraftPacks, listPacks, packFilterSchema } from "@/domain/admin/packs";
import { ActionButton } from "@/components/admin/admin-form";
import { NewPackButton } from "@/components/admin/kind-picker";
import { Badge, Empty, euro, Langs, PageHead, StatusBadge, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { movePackAction } from "../_actions/packs";
import { adminPage } from "../_lib/guard";
import { KIND_LABEL, WORLD_LABEL } from "./labels";

export const metadata: Metadata = { title: "Pakid" };

export default async function PacksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/packs"))) return null;
  const sp = await searchParams;
  const filter = packFilterSchema.parse({ world: sp.world, kind: sp.kind, status: sp.status });
  const db = getDb();
  // empty drafts left behind an hour ago go before the list is read (docs/design/admin.md 2.3)
  await deleteEmptyDraftPacks(db);
  const rows = await listPacks(db, filter);
  const filtered = !!(filter.world || filter.kind || filter.status);
  const filterArg = { world: filter.world, kind: filter.kind, status: filter.status };

  return (
    <>
      <PageHead title="Pakid">
        <NewPackButton />
      </PageHead>

      <form className={ui.filters} method="get">
        <div className="sg-field" style={{ marginBottom: 0 }}>
          <label htmlFor="f-world">Maailm</label>
          <select id="f-world" name="world" className="sg-select" defaultValue={filter.world ?? ""}>
            <option value="">Kõik</option>
            {Object.entries(WORLD_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="sg-field" style={{ marginBottom: 0 }}>
          <label htmlFor="f-kind">Tüüp</label>
          <select id="f-kind" name="kind" className="sg-select" defaultValue={filter.kind ?? ""}>
            <option value="">Kõik</option>
            {Object.entries(KIND_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="sg-field" style={{ marginBottom: 0 }}>
          <label htmlFor="f-status">Olek</label>
          <select id="f-status" name="status" className="sg-select" defaultValue={filter.status ?? ""}>
            <option value="">Kõik</option>
            <option value="draft">Mustand</option>
            <option value="published">Avaldatud</option>
            <option value="archived">Arhiivis</option>
          </select>
        </div>
        <button className="sg-btn sg-btn--ghost" type="submit">
          Näita
        </button>
        {filtered ? (
          <Link className={ui.small} href="/admin/packs">
            Tühista filter
          </Link>
        ) : null}
      </form>

      <p className={`${ui.hint}`} style={{ marginBottom: "0.6rem" }}>
        Järjekord on sama, mis poes ja maailmade lehtedel (esile tõstetud pakid tulevad seal ette). Nooled liigutavad pakki
        {filtered ? " nähtavate pakkide seas" : ""}.
      </p>

      <div className={ui.tableWrap}>
        {rows.length ? (
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Järjekord</th>
                <th>Pealkiri</th>
                <th>Maailm / tüüp</th>
                <th>Olek</th>
                <th className={ui.num}>Hind</th>
                <th className={ui.num}>Sisu</th>
                <th>Keeled</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ pack, cardCount, scenarioCount }, i) => (
                <tr key={pack.id}>
                  <td className={ui.nowrap}>
                    <span className={ui.row} style={{ gap: "0.25rem", flexWrap: "nowrap" }}>
                      <ActionButton action={movePackAction.bind(null, pack.id, "up", filterArg)} title="Üles" disabled={i === 0}>
                        ↑
                      </ActionButton>
                      <ActionButton action={movePackAction.bind(null, pack.id, "down", filterArg)} title="Alla" disabled={i === rows.length - 1}>
                        ↓
                      </ActionButton>
                    </span>
                  </td>
                  <td>
                    <Link href={`/admin/packs/${pack.id}`} style={{ fontWeight: 600 }}>
                      {pick(pack.title, "et") || "Nimetu pakk"}
                    </Link>
                    <div className={`${ui.small} ${ui.faint} ${ui.mono}`}>
                      {pack.slug}
                      {pack.featured ? " · esile tõstetud" : ""}
                    </div>
                  </td>
                  <td className={ui.nowrap}>
                    <span className={ui.muted}>{WORLD_LABEL[pack.world]}</span> · {KIND_LABEL[pack.kind]}
                  </td>
                  <td>
                    <StatusBadge status={pack.status} />
                  </td>
                  <td className={ui.num}>{pack.priceCents === 0 ? <Badge tone="info">Tasuta</Badge> : euro(pack.priceCents)}</td>
                  <td className={ui.num}>{pack.kind === "scenarios" ? `${scenarioCount} stsen.` : `${cardCount} kaarti`}</td>
                  <td>
                    <Langs values={[pack.title, pack.tagline, pack.description]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>{filtered ? "Selle filtriga pakke pole." : "Pakke veel pole."}</Empty>
        )}
      </div>
    </>
  );
}
