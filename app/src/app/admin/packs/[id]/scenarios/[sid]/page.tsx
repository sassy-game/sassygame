import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getPack } from "@/domain/admin/packs";
import { getScenario } from "@/domain/admin/scenarios";
import { ActionButton } from "@/components/admin/admin-form";
import { PageHead, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { deleteScenarioAction } from "../../../../_actions/packs";
import { adminPage } from "../../../../_lib/guard";
import { ScenarioForm } from "../scenario-form";

export const metadata: Metadata = { title: "Stsenaarium" };

export default async function ScenarioPage({ params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  if (!(await adminPage(`/admin/packs/${id}`))) return null;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(sid).success) notFound();
  const db = getDb();
  const [pack, scenario] = await Promise.all([getPack(db, id), getScenario(db, id, sid)]);
  if (!pack || !scenario) notFound();
  return (
    <>
      <PageHead title={pick(scenario.title, "et") || scenario.slug} crumb={{ href: `/admin/packs/${pack.id}#stsenaariumid`, label: pick(pack.title, "et") || pack.slug }}>
        <a className="sg-btn sg-btn--ghost" href={`/et/play/${pack.slug}/${scenario.slug}`} target="_blank" rel="noreferrer">
          Eelvaade ↗
        </a>
      </PageHead>
      <div className="sg-panel">
        <ScenarioForm packId={pack.id} scenario={scenario} />
      </div>
      <section className={ui.section}>
        <ActionButton action={deleteScenarioAction.bind(null, pack.id, scenario.id, true)} variant="danger" confirm="Kustutada see stsenaarium jäädavalt?">
          Kustuta stsenaarium
        </ActionButton>
      </section>
    </>
  );
}
