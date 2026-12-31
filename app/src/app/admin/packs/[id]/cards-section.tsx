import { AdminForm } from "@/components/admin/admin-form";
import { BulkPasteFields } from "@/components/admin/bulk-paste";
import { CardTable } from "@/components/admin/card-table";
import { Disclosure } from "@/components/admin/disclosure";
import { ui } from "@/components/admin/ui";
import { cardTypeLabel, type Card } from "@/domain/admin/cards";
import type { StoredCard } from "@/domain/admin/card-cells";
import type { Pack } from "@/domain/admin/packs";
import { CARD_TYPES_OF_KIND, WORLD_OF_KIND } from "@/domain/game-kinds";
import { bulkCardsAction } from "../../_actions/packs";

const DECK_NOTE =
  "Väljakutsed on üks kaardipakk. Küsimused ja valikud tulevad igas mängus uues järjekorras, üllatuskaardid aga alati sellel kohal, kuhu need siin nimekirjas paned (lohista rida, et kohta muuta). Küsimus: loete ette ja räägite. Valik: A või B, mille üle arutate. Üllatuskaart: punane ülesanne sellele, kes kaardi avas; kui annad sellele kaks valikut, valib mängija, kas teeb ise või laseb partneril teha. Tüüpi saab vahetada rea nupust.";

const stored = (c: Card): StoredCard => ({ id: c.id, type: c.type, level: c.level, position: c.position, body: c.body, optionA: c.optionA, optionB: c.optionB });

/** The cards of a pack: the table you type in (each row saves itself), and pasting many at once. */
export function CardsSection({ pack, cards }: { pack: Pack; cards: Card[] }) {
  const types = CARD_TYPES_OF_KIND[pack.kind];
  const typeLabels = Object.fromEntries(types.map((t) => [t, cardTypeLabel(t)]));
  // the row's type button is small: "Valik (kaks varianti)" → "Valik"
  const shortLabels = Object.fromEntries(types.map((t) => [t, typeLabels[t].replace(/\s*\(.*\)$/, "")]));
  const note = WORLD_OF_KIND[pack.kind] === "games" ? DECK_NOTE : undefined;

  return (
    <section className={ui.section} id="kaardid">
      <div className={ui.sectionHead}>
        <h2>Kaardid</h2>
      </div>
      {note ? (
        <>
          <p className={`sg-note ${ui.wideOnly}`}>{note}</p>
          {/* a phone: the cards come first, how the pack plays is a tap away */}
          <Disclosure summary="Kuidas see pakk mängus töötab" className={ui.phoneOnly}>
            <p>{note}</p>
          </Disclosure>
        </>
      ) : null}

      <CardTable packId={pack.id} types={[...types]} typeLabels={shortLabels} cards={cards.map(stored)} />

      <Disclosure summary="Kleebi hulgi: palju kaarte korraga">
        <AdminForm action={bulkCardsAction.bind(null, pack.id)} reset submitLabel="Lisa read" inlineBar>
          <BulkPasteFields types={types.map((t) => ({ value: t, label: typeLabels[t] }))} existing={cards.map((c) => ({ id: c.id, type: c.type }))} />
        </AdminForm>
      </Disclosure>
    </section>
  );
}
