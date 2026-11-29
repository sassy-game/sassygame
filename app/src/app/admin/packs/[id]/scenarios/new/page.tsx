import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getPack } from "@/domain/admin/packs";
import { PageHead } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { adminPage } from "../../../../_lib/guard";
import { ScenarioForm } from "../scenario-form";

export const metadata: Metadata = { title: "Uus stsenaarium" };

export default async function NewScenarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/packs/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const pack = await getPack(getDb(), id);
  if (!pack || pack.kind !== "scenarios") notFound();
  return (
    <>
      <PageHead title="Uus stsenaarium" crumb={{ href: `/admin/packs/${pack.id}#stsenaariumid`, label: pick(pack.title, "et") || pack.slug }} />
      <div className="sg-panel">
        <ScenarioForm packId={pack.id} scenario={null} />
      </div>
    </>
  );
}
