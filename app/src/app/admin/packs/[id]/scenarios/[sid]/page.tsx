import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getPack } from "@/domain/admin/packs";
import { getScenario } from "@/domain/admin/scenarios";
import { ActionButton } from "@/components/admin/admin-form";
import { Inspector, InspectorSection, InspectorToggle } from "@/components/admin/inspector";
import { PageHead, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { deleteScenarioAction } from "../../../../_actions/packs";
import { adminPage } from "../../../../_lib/guard";
import { ScenarioAddress, ScenarioSettings, ScenarioTexts } from "../scenario-form";

export const metadata: Metadata = { title: "Stsenaarium" };

// The scenario editor (docs/design/admin.md 6.5): texts and steps in the middle, the timer, address and cover in the
// inspector. Everything saves itself; the scenario reaches players with its pack.

export default async function ScenarioPage({ params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  if (!(await adminPage(`/admin/packs/${id}`))) return null;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(sid).success) notFound();
  const db = getDb();
  const [pack, scenario] = await Promise.all([getPack(db, id), getScenario(db, id, sid)]);
  if (!pack || !scenario) notFound();
  const title = pick(scenario.title, "et") || "Nimetu stsenaarium";
  const steps = scenario.steps.length;

  return (
    <>
      <PageHead title={title} crumb={{ href: `/admin/packs/${pack.id}#stsenaariumid`, label: pick(pack.title, "et") || "Nimetu pakk" }}>
        <span className={ui.headFacts}>
          {steps ? `${steps} ${steps === 1 ? "samm" : "sammu"}` : "Samme pole"}
          {scenario.timerMinMinutes !== null ? ` · ${scenario.timerMinMinutes}–${scenario.timerMaxMinutes} min` : ""}
        </span>
        <InspectorToggle />
      </PageHead>

      <div className={ui.editor} data-editor>
        <div className={ui.editorMain}>
          <div className="sg-panel">
            <ScenarioTexts packId={pack.id} scenario={scenario} />
          </div>
        </div>
        <Inspector>
          <InspectorSection title="Taimer ja kaanepilt">
            <ScenarioSettings packId={pack.id} scenario={scenario} />
          </InspectorSection>
          <InspectorSection title="Link">
            <ScenarioAddress packId={pack.id} packSlug={pack.slug} scenario={scenario} />
            {scenario.title.et ? (
              <a className={ui.small} href={`/et/play/${pack.slug}/${scenario.slug}`} target="_blank" rel="noreferrer">
                Nii näeb mängija ↗
              </a>
            ) : (
              <p className={ui.hint}>Ilma pealkirjata stsenaariumi mängijad ei näe.</p>
            )}
          </InspectorSection>
          <InspectorSection title="Kustuta stsenaarium">
            <p className={ui.hint}>Seda ei saa tagasi võtta.</p>
            <ActionButton action={deleteScenarioAction.bind(null, pack.id, scenario.id, true)} variant="danger" confirm={`Kustutada stsenaarium „${title}“ jäädavalt?`}>
              Kustuta jäädavalt
            </ActionButton>
          </InspectorSection>
        </Inspector>
      </div>
    </>
  );
}
