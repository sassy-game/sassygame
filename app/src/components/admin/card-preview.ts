import type { CardType } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import type { I18n } from "@/i18n/field";

// What the pack editor's "Nii näeb mängija" shows: the cards as the card table holds them (as typed, saved or not), the
// card the focus was last in and its language. The table writes, the preview in the inspector reads; one pack at a time.

export type PreviewCard = { key: string; type: CardType; level: number; body: I18n; optionA: I18n; optionB: I18n };
export type PreviewState = { packId: string; cards: PreviewCard[]; key: string | null; lang: Locale };

let state: PreviewState | null = null;
const listeners = new Set<() => void>();
function set(next: PreviewState) {
  state = next;
  for (const fn of listeners) fn();
}

export const cardPreview = {
  get: (): PreviewState | null => state,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  /** The table's cards, after every change (another pack's table starts over at its first card, in Estonian). */
  cards(packId: string, cards: PreviewCard[]) {
    const same = state?.packId === packId;
    let key = same ? state!.key : null;
    // a card that is gone (deleted, or saved and now known by its id) leaves its place to the one there now
    if (key && !cards.some((c) => c.key === key)) {
      const at = state!.cards.findIndex((c) => c.key === key);
      key = cards[Math.min(Math.max(at, 0), cards.length - 1)]?.key ?? null;
    }
    set({ packId, cards, key, lang: same ? state!.lang : "et" });
  },
  /** The card to show, and its language when known: the focus moved into it, or an arrow was pressed. */
  show(packId: string, key: string, lang?: Locale) {
    if (!state || state.packId !== packId) return;
    if (state.key === key && (!lang || lang === state.lang)) return;
    set({ ...state, key, lang: lang ?? state.lang });
  },
  /** The language picked in the table. */
  lang(packId: string, lang: Locale) {
    if (!state || state.packId !== packId || state.lang === lang) return;
    set({ ...state, lang });
  },
};
