import Link from "next/link";
import { ActionButton } from "@/components/admin/admin-form";
import { Empty, Langs, ui } from "@/components/admin/ui";
import type { Scenario } from "@/domain/admin/scenarios";
import { pick } from "@/i18n/field";
import { createDraftScenarioAction, deleteScenarioAction, moveScenarioAction } from "../../_actions/packs";
import { RatingShort } from "@/components/admin/rating";
import type { Score } from "@/domain/ratings";

/** The scenarios of a GAME ROOM pack, in order. */
export function ScenariosSection({ packId, scenarios, scores }: { packId: string; scenarios: Scenario[]; scores: Map<string, Score> }) {
  return (
    <section className={ui.section} id="stsenaariumid">
      <div className={ui.sectionHead}>
        <h2>Stsenaariumid ({scenarios.length})</h2>
        <ActionButton action={createDraftScenarioAction.bind(null, packId)} variant="primary">
          + Lisa stsenaarium
        </ActionButton>
      </div>
      <div className={ui.tableWrap}>
        {scenarios.length ? (
          <table className={ui.table}>
            <thead>
              <tr>
                <th>Järjekord</th>
                <th>Pealkiri</th>
                <th className={ui.num}>Samme</th>
                <th>Taimer</th>
                <th>Keeled</th>
                <th>Hinnang</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {scenarios.map((s, i) => (
                <tr key={s.id}>
                  <td className={ui.nowrap} data-tools>
                    <span className={ui.row} style={{ gap: "0.25rem", flexWrap: "nowrap" }}>
                      <ActionButton action={moveScenarioAction.bind(null, packId, s.id, "up")} title="Üles" disabled={i === 0}>
                        ↑
                      </ActionButton>
                      <ActionButton action={moveScenarioAction.bind(null, packId, s.id, "down")} title="Alla" disabled={i === scenarios.length - 1}>
                        ↓
                      </ActionButton>
                    </span>
                  </td>
                  {/* order: on a phone the title comes first (desktop table cells ignore it) */}
                  <td data-main style={{ order: -1 }}>
                    <Link href={`/admin/packs/${packId}/scenarios/${s.id}`} style={{ fontWeight: 600 }}>
                      {pick(s.title, "et") || "Nimetu stsenaarium"}
                    </Link>
                    <div className={`${ui.small} ${ui.faint} ${ui.mono}`}>{s.slug}</div>
                  </td>
                  <td className={ui.num} data-label="Samme">{s.steps.length}</td>
                  <td className={ui.nowrap}>{s.timerMinMinutes !== null ? `${s.timerMinMinutes}–${s.timerMaxMinutes} min` : "–"}</td>
                  <td>
                    <Langs values={[s.title, s.intro, ...s.steps]} />
                  </td>
                  <td data-label="Hinnang">{scores.get(s.id) ? <RatingShort score={scores.get(s.id)} /> : null}</td>
                  <td className={ui.num} data-tools>
                    <ActionButton action={deleteScenarioAction.bind(null, packId, s.id, false)} title="Kustuta" danger confirm={`Kustutada stsenaarium „${pick(s.title, "et") || "Nimetu stsenaarium"}“?`}>
                      ✕
                    </ActionButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>Stsenaariume veel pole.</Empty>
        )}
      </div>
    </section>
  );
}
