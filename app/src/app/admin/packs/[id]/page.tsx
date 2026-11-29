import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { orders } from "@/db/schema";
import { listCards } from "@/domain/admin/cards";
import { getPack } from "@/domain/admin/packs";
import { deleteEmptyDraftScenarios, listScenarios } from "@/domain/admin/scenarios";
import { ActionButton } from "@/components/admin/admin-form";
import { CardCount } from "@/components/admin/card-count";
import { Disclosure } from "@/components/admin/disclosure";
import { Inspector, InspectorSection, InspectorToggle } from "@/components/admin/inspector";
import { StatusButton } from "@/components/admin/publish";
import { euro, PageHead, StatusBadge, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { deletePackAction, packChecksAction, setPackStatusAction } from "../../_actions/packs";
import { adminPage } from "../../_lib/guard";
import { KIND_LABEL, WORLD_LABEL } from "../labels";
import { PackAddress, PackSettings, PackTexts } from "../pack-form";
import { CardsSection } from "./cards-section";
import { ScenariosSection } from "./scenarios-section";

export const metadata: Metadata = { title: "Pakk" };

// The pack editor (docs/design/admin.md 6.3): the texts and the cards (or scenarios) in the middle, the settings in the
// inspector, one status button in the head. Everything saves itself; publishing and hiding are the explicit steps.

export default async function PackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/packs/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const pack = await getPack(db, id);
  if (!pack) notFound();
  // scenarios opened by "+ Lisa stsenaarium" and left empty go away after an hour
  if (pack.kind === "scenarios") await deleteEmptyDraftScenarios(db, pack.id);
  const [cards, scenarios, [sold]] = await Promise.all([
    listCards(db, id),
    pack.kind === "scenarios" ? listScenarios(db, id) : Promise.resolve([]),
    db.select({ id: orders.id }).from(orders).where(eq(orders.packId, id)).limit(1),
  ]);
  const title = pick(pack.title, "et") || "Nimetu pakk";
  const n = scenarios.length;
  const content = `${n} ${n === 1 ? "stsenaarium" : "stsenaariumi"}`;
  // the cards change without a page render, so the question does not count them
  const gone = pack.kind === "scenarios" ? (n ? `${n === 1 ? "Kustub" : "Kustuvad"} ka selle ${content}. ` : "") : "Kustuvad ka kõik selle kaardid. ";

  return (
    <>
      <PageHead title={title} crumb={{ href: "/admin/packs", label: "Pakid" }} badge={<StatusBadge status={pack.status} />}>
        <span className={ui.headFacts}>
          {WORLD_LABEL[pack.world]} · {KIND_LABEL[pack.kind]} · {pack.kind === "scenarios" ? content : <CardCount packId={pack.id} initial={cards.length} />} ·{" "}
          {pack.priceCents ? euro(pack.priceCents) : "tasuta"}
        </span>
        <InspectorToggle />
        <a className="sg-btn sg-btn--ghost" href={`/et/play/${pack.slug}`} target="_blank" rel="noreferrer">
          Eelvaade ↗
        </a>
        <StatusButton what="pack" status={pack.status} checks={packChecksAction.bind(null, pack.id)} setStatus={setPackStatusAction.bind(null, pack.id)} />
      </PageHead>

      <div className={ui.editor}>
        <div className={ui.editorMain}>
          <Disclosure summary="Paki tekstid" defaultOpen={!pack.title.et || !cards.length}>
            <PackTexts pack={pack} />
          </Disclosure>
          {pack.kind === "scenarios" ? <ScenariosSection packId={pack.id} scenarios={scenarios} /> : <CardsSection pack={pack} cards={cards} />}
        </div>

        <Inspector>
          <InspectorSection title="Seaded">
            <PackSettings pack={pack} hasContent={cards.length + scenarios.length > 0} />
          </InspectorSection>
          <InspectorSection title="Link">
            <PackAddress pack={pack} />
            {pack.status === "published" ? (
              <a className={ui.small} href={`/et/packs/${pack.slug}`} target="_blank" rel="noreferrer">
                Ava poe leht ↗
              </a>
            ) : null}
          </InspectorSection>
          <InspectorSection title="Kustuta pakk">
            <p className={ui.hint}>
              {sold
                ? "Pakil on tellimusi, seda ei saa kustutada. Peida see poest: ostnud näevad pakki edasi."
                : "Kustutab paki koos kaartide ja stsenaariumidega. Seda ei saa tagasi võtta."}
            </p>
            <ActionButton
              action={deletePackAction.bind(null, pack.id, true)}
              variant="danger"
              disabled={!!sold}
              confirm={`Kustutada pakk „${title}“?`}
              confirmBody={`${gone}Seda ei saa tagasi võtta.`}
              confirmLabel="Kustuta pakk"
            >
              Kustuta jäädavalt
            </ActionButton>
            <p className={ui.hint}>
              Loodud {pack.createdAt.toLocaleDateString("et-EE")} · <Link href={`/admin/packs?world=${pack.world}`}>teised selle maailma pakid</Link>
            </p>
          </InspectorSection>
        </Inspector>
      </div>
    </>
  );
}
