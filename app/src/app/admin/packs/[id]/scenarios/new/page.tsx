import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getPack } from "@/domain/admin/packs";
import { createDraftScenario } from "@/domain/admin/scenarios";
import { adminPage } from "../../../../_lib/guard";

/** An old "new scenario" link: the scenario is made at once and its editor opens. */
export default async function NewScenarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/packs/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const pack = await getPack(db, id);
  if (!pack || pack.kind !== "scenarios") notFound();
  const { id: sid } = await createDraftScenario(db, pack.id);
  redirect(`/admin/packs/${pack.id}/scenarios/${sid}`);
}
