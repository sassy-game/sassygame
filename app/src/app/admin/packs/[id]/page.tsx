import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { listCards } from "@/domain/admin/cards";
import { getPack } from "@/domain/admin/packs";
import { listScenarios } from "@/domain/admin/scenarios";
import { ActionButton } from "@/components/admin/admin-form";
import { PageHead, StatusBadge, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { deletePackAction } from "../../_actions/packs";
import { adminPage } from "../../_lib/guard";
import { KIND_LABEL, WORLD_LABEL } from "../labels";
import { PackForm } from "../pack-form";
import { CardsSection } from "./cards-section";
import { ScenariosSection } from "./scenarios-section";

export const metadata: Metadata = { title: "Pakk" };

export default async function PackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/packs/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const pack = await getPack(db, id);
  if (!pack) notFound();
  const [cards, scenarios] = await Promise.all([listCards(db, id), pack.kind === "scenarios" ? listScenarios(db, id) : Promise.resolve([])]);

  return (
    <>
      <PageHead title={pick(pack.title, "et") || pack.slug} crumb={{ href: "/admin/packs", label: "Pakid" }} badge={<StatusBadge status={pack.status} />}>
        <span className={`${ui.small} ${ui.muted}`}>
          {WORLD_LABEL[pack.world]} · {KIND_LABEL[pack.kind]}
        </span>
        <a className="sg-btn sg-btn--ghost" href={`/et/play/${pack.slug}`} target="_blank" rel="noreferrer">
          Eelvaade ↗
        </a>
        <a className="sg-btn sg-btn--ghost" href={`/et/packs/${pack.slug}`} target="_blank" rel="noreferrer">
          Poe leht ↗
        </a>
      </PageHead>

      <div className="sg-panel">
        <PackForm pack={pack} hasContent={cards.length + scenarios.length > 0} />
      </div>

      {pack.kind === "scenarios" ? <ScenariosSection packId={pack.id} scenarios={scenarios} /> : <CardsSection pack={pack} cards={cards} />}

      <section className={ui.section}>
        <details className={`${ui.details} ${ui.danger}`}>
          <summary>Kustuta pakk</summary>
          <div>
            <p className={ui.muted}>
              Kustutab paki koos kaartide ja stsenaariumidega. Pakki, millel on tellimusi, ei saa kustutada: arhiveeri see (olek „Arhiivis“).
            </p>
            <ActionButton action={deletePackAction.bind(null, pack.id)} variant="danger" confirm={`Kustutada pakk „${pick(pack.title, "et")}“ jäädavalt?`}>
              Kustuta jäädavalt
            </ActionButton>
          </div>
        </details>
        <p className={ui.hint}>
          Loodud {pack.createdAt.toLocaleDateString("et-EE")} · <Link href={`/admin/packs?world=${pack.world}`}>teised selle maailma pakid</Link>
        </p>
      </section>
    </>
  );
}
