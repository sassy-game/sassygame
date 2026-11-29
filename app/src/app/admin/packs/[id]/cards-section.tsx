import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { BulkPasteFields } from "@/components/admin/bulk-paste";
import { CardFields } from "@/components/admin/card-fields";
import { ListItem } from "@/components/admin/list-item";
import { Badge, Langs, ui } from "@/components/admin/ui";
import { cardTypeLabel, type Card } from "@/domain/admin/cards";
import type { Pack } from "@/domain/admin/packs";
import { CARD_TYPES_OF_KIND, type CardType } from "@/domain/game-kinds";
import { addCardAction, bulkCardsAction, deleteCardAction, moveCardAction, saveCardAction } from "../../_actions/packs";

const SURPRISE_NOTE = "„Üllatuskaart“ on see-või-too paki vahele segatud ülesanne: valikute asemel tuleb väike ülesanne.";

/** The parts a card's type needs, for the language chips. */
const partsOf = (c: Card) => (c.type === "choice" ? [c.optionA, c.optionB] : c.type === "guess" && c.optionA.et ? [c.body, c.optionA, c.optionB] : [c.body]);

/** The cards of a pack: add one, add many, and the ordered list with edit, move and delete. */
export function CardsSection({ pack, cards }: { pack: Pack; cards: Card[] }) {
  const allowed = CARD_TYPES_OF_KIND[pack.kind];
  const types = allowed.map((t) => ({ value: t, label: cardTypeLabel(t, pack.kind) }));
  const note = pack.kind === "this_or_that" ? SURPRISE_NOTE : undefined;
  const levels = new Map<number, number>();
  for (const c of cards) levels.set(c.level, (levels.get(c.level) ?? 0) + 1);

  return (
    <section className={ui.section} id="kaardid">
      <div className={ui.sectionHead}>
        <h2>Kaardid ({cards.length})</h2>
        <span className={`${ui.small} ${ui.muted}`}>
          {[...levels.entries()]
            .sort(([a], [b]) => a - b)
            .map(([l, n]) => `tase ${l}: ${n}`)
            .join(" · ")}
        </span>
      </div>
      {note ? <p className="sg-note">{note}</p> : null}

      <details className={ui.details} open={cards.length === 0}>
        <summary>Lisa kaart</summary>
        <div>
          <AdminForm action={addCardAction.bind(null, pack.id)} reset submitLabel="Lisa kaart" inlineBar>
            <CardFields types={types} defaultType={allowed[0] as CardType} surpriseNote={note} autoFocus />
          </AdminForm>
        </div>
      </details>

      <details className={ui.details}>
        <summary>Kiirsisestus: palju kaarte korraga</summary>
        <div>
          <AdminForm action={bulkCardsAction.bind(null, pack.id)} reset submitLabel="Salvesta read" inlineBar>
            <BulkPasteFields types={types} existing={cards.map((c) => ({ id: c.id, type: c.type }))} />
          </AdminForm>
        </div>
      </details>

      {cards.length ? (
        <ol className={ui.list}>
          {cards.map((c, i) => {
            const text = c.type === "choice" ? [c.body.et, `${c.optionA.et ?? "?"} / ${c.optionB.et ?? "?"}`].filter(Boolean).join(": ") : (c.body.et ?? "");
            return (
              <ListItem
                key={c.id}
                no={i + 1}
                summary={
                  <>
                    <span className={ui.itemText} data-missing={!text || undefined}>
                      {text || "eesti tekst puudub"}
                    </span>
                    <span className={ui.itemMeta}>
                      <Badge tone={c.type === "task" && pack.kind === "this_or_that" ? "info" : "off"}>{cardTypeLabel(c.type, pack.kind)}</Badge>
                      <span>tase {c.level}</span>
                      {c.type === "guess" && c.optionA.et ? (
                        <span>
                          {c.optionA.et} / {c.optionB.et}
                        </span>
                      ) : null}
                      <Langs values={partsOf(c)} />
                    </span>
                  </>
                }
                actions={
                  <>
                    <ActionButton action={moveCardAction.bind(null, pack.id, c.id, "up")} title="Üles" disabled={i === 0}>
                      ↑
                    </ActionButton>
                    <ActionButton action={moveCardAction.bind(null, pack.id, c.id, "down")} title="Alla" disabled={i === cards.length - 1}>
                      ↓
                    </ActionButton>
                    <ActionButton action={deleteCardAction.bind(null, pack.id, c.id)} title="Kustuta" danger confirm={`Kustutada kaart ${i + 1}?`}>
                      ✕
                    </ActionButton>
                  </>
                }
                editor={
                  <AdminForm action={saveCardAction.bind(null, pack.id, c.id)} submitLabel="Salvesta kaart" inlineBar>
                    <CardFields
                      types={types}
                      defaultType={c.type}
                      defaultLevel={c.level}
                      body={c.body}
                      optionA={c.optionA}
                      optionB={c.optionB}
                      surpriseNote={note}
                    />
                  </AdminForm>
                }
              />
            );
          })}
        </ol>
      ) : (
        <p className={ui.muted}>Kaarte veel pole.</p>
      )}
    </section>
  );
}
