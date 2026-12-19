import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { sitePhotosOrDefault } from "@/domain/site-photos";
import { orders } from "@/db/schema";
import { listCards } from "@/domain/admin/cards";
import { getPack } from "@/domain/admin/packs";
import { deleteEmptyDraftScenarios, listScenarios } from "@/domain/admin/scenarios";
import { ActionButton } from "@/components/admin/admin-form";
import { CardCount } from "@/components/admin/card-count";
import { Disclosure } from "@/components/admin/disclosure";
import { EditorPhone } from "@/components/admin/editor-phone";
import { PlayerPreview } from "@/components/admin/player-preview";
import { packPhoto } from "@/components/photo/photos";
import { Inspector, InspectorSection, InspectorToggle } from "@/components/admin/inspector";
import { StatusButton } from "@/components/admin/publish";
import { TryGuide } from "@/components/admin/try-guide";
import { TryLink } from "@/components/admin/try-link";
import { fmtDateTime } from "@/domain/admin/form";
import { packFingerprint, tryState } from "@/domain/play/tried";
import { euro, PageHead, StatusBadge, ui } from "@/components/admin/ui";
import { pick } from "@/i18n/field";
import { deletePackAction, packChecksAction, setPackStatusAction } from "../../_actions/packs";
import { adminPage } from "../../_lib/guard";
import { kindWithWorld, WORLD_LABEL } from "../labels";
import { PackAddress, PackSettings, PackTexts } from "../pack-form";
import { CardsSection } from "./cards-section";
import { ScenariosSection } from "./scenarios-section";
import { PlayerComments, RatingPanel } from "@/components/admin/rating";
import { packComments, packRating } from "@/domain/ratings";

export const metadata: Metadata = { title: "Pakk" };

// The pack editor (docs/design/admin.md 6.3): the texts and the cards (or scenarios) in the middle, the settings in the
// inspector, one status button in the head. Everything saves itself; publishing and hiding are the explicit steps.
// On a phone (phone-pass 3.6, 3.9, 3.13): the status tag and the facts under the top bar, one switch between the cards,
// the texts and the settings, preview and hiding in the top bar's "…"; the tab bar gives the bottom edge to the composer.

export default async function PackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/packs/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const pack = await getPack(db, id);
  if (!pack) notFound();
  // scenarios opened by "+ Lisa stsenaarium" and left empty go away after an hour
  if (pack.kind === "scenarios") await deleteEmptyDraftScenarios(db, pack.id);
  const [cards, scenarios, [sold], photos, fp, rating, comments] = await Promise.all([
    listCards(db, id),
    pack.kind === "scenarios" ? listScenarios(db, id) : Promise.resolve([]),
    db.select({ id: orders.id }).from(orders).where(eq(orders.packId, id)).limit(1),
    sitePhotosOrDefault(db),
    packFingerprint(db, pack),
    packRating(db, id),
    packComments(db, id),
  ]);
  // "Proovi läbi": the game as a buyer sees it, in this tab (a pack that is not live yet shows the try bar there)
  const tryHref = `/et/play/${pack.slug}`;
  const title = pick(pack.title, "et") || "Nimetu pakk";
  const n = scenarios.length;
  const content = `${n} ${n === 1 ? "stsenaarium" : "stsenaariumi"}`;
  // the cards change without a page render, so the question does not count them
  const gone = pack.kind === "scenarios" ? (n ? `${n === 1 ? "Kustub" : "Kustuvad"} ka selle ${content}. ` : "") : "Kustuvad ka kõik selle kaardid. ";
  const checks = packChecksAction.bind(null, pack.id);
  const setStatus = setPackStatusAction.bind(null, pack.id);
  const count = pack.kind === "scenarios" ? content : <CardCount packId={pack.id} initial={cards.length} />;
  const price = pack.priceCents ? euro(pack.priceCents) : "tasuta";

  return (
    <>
      <PageHead title={title} crumb={{ href: "/admin/packs", label: "Pakid" }} badge={<span className={ui.wideOnly}><StatusBadge status={pack.status} /></span>}>
        <span className={`${ui.headFacts} ${ui.wideOnly}`}>
          {kindWithWorld(pack.kind)} · {count} · {price}
        </span>
        <span className={ui.wideOnly}>
          <InspectorToggle />
        </span>
        {pack.status === "published" ? (
          <TryLink className={`sg-btn sg-btn--ghost ${ui.wideOnly}`} href={tryHref}>
            Proovi läbi
          </TryLink>
        ) : null}
        <span className={ui.wideOnly}>
          <StatusButton what="pack" status={pack.status} checks={checks} setStatus={setStatus} />
        </span>
      </PageHead>

      <EditorPhone
        what="pack"
        status={pack.status}
        facts={
          <>
            {WORLD_LABEL[pack.world]}, {count}, {price}
          </>
        }
        checks={checks}
        setStatus={setStatus}
        links={[{ href: tryHref, label: "Proovi läbi", here: true }, ...(pack.status === "published" ? [{ href: `/et/packs/${pack.slug}`, label: "Poe leht" }] : [])]}
        menuLabel={pack.status === "published" ? "Paki menüü: proovi läbi, peida poest" : "Paki menüü: proovi läbi, avalda"}
        views={[
          { value: "cards", label: pack.kind === "scenarios" ? "Stsenaariumid" : "Kaardid" },
          { value: "texts", label: "Tekstid" },
          { value: "settings", label: "Seaded" },
        ]}
        initial={pack.title.et ? "cards" : "texts"}
      >
        {pack.status !== "published" ? <TryGuide state={tryState(pack, fp)} at={pack.triedAt ? fmtDateTime(pack.triedAt) : null} href={tryHref} /> : null}
        <div className={ui.editor} data-editor>
          <div className={ui.editorMain}>
            <div data-pane="texts">
              <Disclosure summary="Nimi ja kirjeldus" defaultOpen={!pack.title.et || !cards.length}>
                <PackTexts pack={pack} />
              </Disclosure>
            </div>
            <div data-pane="cards">
              {pack.kind === "scenarios" ? <ScenariosSection packId={pack.id} scenarios={scenarios} scores={rating.scenarios} /> : <CardsSection pack={pack} cards={cards} />}
            </div>
          </div>

          <Inspector>
            <InspectorSection title="Seaded">
              <PackSettings pack={pack} hasContent={cards.length + scenarios.length > 0} />
            </InspectorSection>
            <InspectorSection title="Mängijate hinnang">
              <RatingPanel rating={rating} />
            </InspectorSection>
            <InspectorSection title={comments.total ? `Mida mängijad kirjutasid (${comments.total})` : "Mida mängijad kirjutasid"}>
              <PlayerComments comments={comments} />
            </InspectorSection>
            <InspectorSection title="Link" phoneTitle="Aadress">
              <PackAddress pack={pack} />
              {pack.status === "published" ? (
                <a className={ui.small} href={`/et/packs/${pack.slug}`} target="_blank" rel="noreferrer">
                  Ava poe leht ↗
                </a>
              ) : null}
            </InspectorSection>
            {pack.kind !== "scenarios" ? (
              <InspectorSection title="Nii näeb mängija">
                <PlayerPreview
                  packId={pack.id}
                  kind={pack.kind}
                  photo={packPhoto(pack)}
                  taskPhoto={photos.task}
                  initial={cards.map((c) => ({ key: c.id, type: c.type, level: c.level, body: c.body, optionA: c.optionA, optionB: c.optionB }))}
                />
              </InspectorSection>
            ) : null}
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
      </EditorPhone>
    </>
  );
}
