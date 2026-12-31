"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { photo } from "@/components/photo/photos";
import { keptBlocks, MAX_BLOCKS, MAX_PACKS, TEXT_MAX, type BlockKind, type CampaignBlock, type Target } from "@/domain/campaign-blocks";
import { LOCALES, type Locale } from "@/i18n/config";
import { pick, type I18n } from "@/i18n/field";
import { useBlockDrag } from "./block-drag";
import { I18nInput, MultiCheck, PrefixErrors, SelectInput, type Option } from "./fields";
import { markFormChanged } from "./form-change";
import { useAdminForm } from "./form-context";
import { Icon } from "./icons";
import { useFlip } from "./motion";
import { oursIn, PhotoPicker, photoSrc } from "./photo-picker";
import { useRestore } from "./use-restore";
import styles from "./admin.module.css";
import table from "./card-table.module.css";
import css from "./letter-blocks.module.css";

// The parts a letter of the owner's own is put together from (canvas "E-mails", board 19), inside its autosave form. A
// part shows what it says; a tap opens its fields under it, one part at a time. It is moved by its grip (block-drag.ts,
// also with the arrow keys), taken out by its ✕ (7 s to take it back) and new ones are added at the end. Every part's
// fields stay in the form while it is closed: "order[]" lists the parts from the top, a part's own fields are named
// "b.<part>.<field>" (domain/campaigns.ts reads them back).

const LABEL: Record<BlockKind, string> = { picture: "Pilt", heading: "Pealkiri", text: "Tekst", packs: "Pakid", code: "Sooduskood", button: "Nupp" };
const ADD: BlockKind[] = ["picture", "heading", "text", "packs", "code", "button"];
const UNDO_MS = 7000;

export type BlockOptions = {
  /** The pages and packs a picture or a button can lead to. */
  targets: Option[];
  codes: Option[];
  packs: Option[];
};

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => (n % 36).toString(36)).join("");

function emptyBlock(is: BlockKind): CampaignBlock {
  const id = newId();
  switch (is) {
    case "picture":
      return { id, is, photo: "photo:closeness", to: "store" };
    case "heading":
    case "text":
      return { id, is, text: {} };
    case "packs":
      return { id, is, packIds: [] };
    case "code":
      return { id, is, codeId: null };
    case "button":
      return { id, is, label: {}, to: "store" };
  }
}

/** The part as its fields say now. */
function readBlock(b: CampaignBlock, part: Element): CampaignBlock {
  const field = (name: string) => part.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="b.${b.id}.${name}"]`);
  const texts = (name: string): I18n => Object.fromEntries(LOCALES.map((l) => [l, field(`${name}.${l}`)?.value ?? ""]));
  const to = () => (field("to")?.value ?? "store") as Target;
  switch (b.is) {
    case "picture":
      return { ...b, to: to() };
    case "heading":
    case "text":
      return { ...b, text: texts("text") };
    case "packs":
      return { ...b, packIds: [...part.querySelectorAll<HTMLInputElement>(`[name="b.${b.id}.packIds[]"]:checked`)].map((x) => x.value) };
    case "code":
      return { ...b, codeId: field("codeId")?.value || null };
    case "button":
      return { ...b, label: texts("label"), to: to() };
  }
}

const nameOf = (options: Option[], value: string) => options.find((o) => o.value === value)?.label;
const leadsTo = (to: Target, o: BlockOptions) => (to === "none" ? null : `viib lehele: ${nameOf(o.targets, to) ?? "Pood"}`);

/** What the closed part says; `empty`: nothing yet, so the letter leaves it out. */
function sayBlock(b: CampaignBlock, lang: Locale, o: BlockOptions): { text: string; empty?: boolean } {
  switch (b.is) {
    case "picture": {
      const to = leadsTo(b.to, o);
      return { text: to ? to[0].toUpperCase() + to.slice(1) : "Ei vii kuhugi" };
    }
    case "heading":
    case "text": {
      const text = pick(b.text, lang);
      return text ? { text } : { text: b.is === "heading" ? "Kirjuta siia pealkiri" : "Kirjuta siia tekst", empty: true };
    }
    case "packs": {
      const names = b.packIds.flatMap((id) => nameOf(o.packs, id) ?? []);
      return names.length ? { text: names.join(", ") } : { text: "Vali pakid", empty: true };
    }
    case "code": {
      const name = b.codeId && nameOf(o.codes, b.codeId);
      return name ? { text: name } : { text: "Vali sooduskood", empty: true };
    }
    case "button": {
      const label = pick(b.label, lang);
      return label ? { text: `${label}, ${leadsTo(b.to, o)}` } : { text: "Kirjuta nupule tekst", empty: true };
    }
  }
}

export function LetterBlocks({ defaultValue, options }: { defaultValue: CampaignBlock[]; options: BlockOptions }) {
  const [blocks, setBlocks] = useState(defaultValue);
  const [open, setOpen] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{ block: CampaignBlock; at: number } | null>(null);
  /** a part just added: its first field gets the focus */
  const [fresh, setFresh] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const snap = useFlip(list);

  const move = (id: string, to: number) => {
    const from = blocks.findIndex((b) => b.id === id);
    if (from < 0 || to < 0 || to >= blocks.length || to === from) return;
    const next = blocks.filter((b) => b.id !== id);
    next.splice(to, 0, blocks[from]);
    snap();
    setBlocks(next);
  };
  const drag = useBlockDrag(list, move);
  // parts added without a connection come back with the form's kept values
  useRestore(list, (values, entries) => {
    if (values("order[]")?.length) setBlocks(keptBlocks(entries));
  });

  // adding, moving, removing a part and choosing a photo fire no input event: tell the form (compared, so a re-run does
  // nothing); what is typed tells it by itself
  const shape = blocks.map((b) => b.id + (b.is === "picture" ? b.photo : "")).join();
  const lastShape = useRef(shape);
  useEffect(() => {
    if (lastShape.current === shape) return;
    lastShape.current = shape;
    markFormChanged(list.current);
  }, [shape]);

  useEffect(() => {
    if (!fresh) return;
    const part = list.current?.querySelector<HTMLElement>(`[data-move="${fresh}"]`);
    part?.scrollIntoView({ block: "nearest" });
    part?.querySelector<HTMLElement>("[data-fields] :is(textarea, input, select, button):not([hidden], [role=tab])")?.focus({ preventScroll: true });
  }, [fresh]);

  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [removed]);

  const change = (id: string, to: (b: CampaignBlock) => CampaignBlock) => setBlocks((all) => all.map((b) => (b.id === id ? to(b) : b)));

  const add = (is: BlockKind) => {
    const block = emptyBlock(is);
    snap();
    setBlocks((all) => [...all, block]);
    setOpen(block.id);
    setFresh(block.id);
  };

  const remove = (block: CampaignBlock) => {
    snap();
    setRemoved({ block, at: blocks.indexOf(block) });
    setBlocks((all) => all.filter((b) => b.id !== block.id));
  };

  const undo = () => {
    if (!removed) return;
    snap();
    setBlocks((all) => [...all.slice(0, removed.at), removed.block, ...all.slice(removed.at)]);
    setRemoved(null);
  };

  const full = blocks.length >= MAX_BLOCKS;
  return (
    <div className={css.editor}>
      <div className={css.parts} ref={list}>
        {blocks.map((b) => (
          <Part
            key={b.id}
            block={b}
            options={options}
            open={open === b.id}
            onToggle={() => setOpen(open === b.id ? null : b.id)}
            onChange={(to) => change(b.id, to)}
            onRemove={() => remove(b)}
            drag={drag}
          />
        ))}
      </div>
      <div className={css.add}>
        <span>Lisa:</span>
        {ADD.map((is) => (
          <button key={is} type="button" className={styles.chipLink} disabled={full} onClick={() => add(is)}>
            {LABEL[is]}
          </button>
        ))}
        {full ? <span>Ühes kirjas saab olla kuni {MAX_BLOCKS} osa.</span> : null}
      </div>
      {removed ? (
        <div className={table.toast} role="status" key={removed.block.id} style={{ "--undo-ms": `${UNDO_MS}ms` } as CSSProperties}>
          <span>{LABEL[removed.block.is]} eemaldatud.</span>
          <button type="button" onClick={undo}>
            Võta tagasi
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Part({
  block: b,
  options,
  open,
  onToggle,
  onChange,
  onRemove,
  drag,
}: {
  block: CampaignBlock;
  options: BlockOptions;
  open: boolean;
  onToggle: () => void;
  onChange: (to: (b: CampaignBlock) => CampaignBlock) => void;
  onRemove: () => void;
  drag: ReturnType<typeof useBlockDrag>;
}) {
  const { lang } = useAdminForm();
  const said = sayBlock(b, lang, options);
  const name = `b.${b.id}`;
  const label = LABEL[b.is];
  const cut = b.is === "picture" ? oursIn(b.photo) : null;
  const typed = (e: FormEvent<HTMLElement>) => {
    const part = e.currentTarget;
    onChange((x) => readBlock(x, part));
  };
  return (
    <div className={css.part} data-move={b.id} data-flip={b.id} data-open={open || undefined}>
      <input type="hidden" name="order[]" value={b.id} />
      <input type="hidden" name={`${name}.is`} value={b.is} />
      <div className={css.head}>
        <button type="button" className={css.grip} data-grip aria-label={`Lohista osa: ${label}`} onPointerDown={(e) => drag.start(e, b.id)} onKeyDown={(e) => drag.keys(e, b.id)}>
          <Icon name="grip" size={18} />
        </button>
        <button type="button" className={css.say} aria-expanded={open} aria-controls={`${b.id}-fields`} onClick={onToggle}>
          {b.is === "picture" ? (
            // eslint-disable-next-line @next/next/no-img-element -- an uploaded image of any size, or one of the pre-sized photos
            <img src={photoSrc(b.photo) ?? ""} alt="" style={{ objectPosition: cut ? photo(cut).position : undefined }} />
          ) : null}
          <span>
            <small>{label}</small>
            <span data-empty={said.empty || undefined}>{said.text}</span>
          </span>
        </button>
        <button type="button" className={css.remove} aria-label={`Eemalda osa: ${label}`} title="Eemalda" onClick={onRemove}>
          <Icon name="x" size={18} />
        </button>
      </div>
      {open ? null : <PrefixErrors prefix={name} />}
      <div id={`${b.id}-fields`} className={css.fields} data-fields hidden={!open} onChange={typed}>
        <Fields first={b} name={name} options={options} onPhoto={(value) => onChange((x) => (x.is === "picture" ? { ...x, photo: value } : x))} />
      </div>
    </div>
  );
}

/** A part's own fields. `first`: what they start with; from then on they keep what is typed themselves. */
function Fields({ first, name, options, onPhoto }: { first: CampaignBlock; name: string; options: BlockOptions; onPhoto: (value: string) => void }) {
  const [start] = useState(first);
  const [picking, setPicking] = useState(false);
  switch (start.is) {
    case "picture": {
      const value = first.is === "picture" ? first.photo : start.photo;
      return (
        <>
          <input type="hidden" name={`${name}.photo`} value={value} />
          <p className={styles.row}>
            <button type="button" className="sg-btn sg-btn--ghost" aria-haspopup="dialog" onClick={() => setPicking(true)}>
              Vaheta pilt
            </button>
          </p>
          <SelectInput name={`${name}.to`} label="Pildile vajutades avaneb" defaultValue={start.to} options={[...options.targets, { value: "none", label: "Mitte midagi" }]} />
          <PhotoPicker
            open={picking}
            onClose={() => setPicking(false)}
            label="Kirja pilt"
            hint="Pilt on kirjas sama lai kui kiri ise. Kõige parem on püstine või ruudukujuline pilt."
            value={value}
            onChange={onPhoto}
            views={[{ shape: "card", label: "Kirjas" }]}
            forLetter
          />
        </>
      );
    }
    case "heading":
      return <I18nInput name={`${name}.text`} label="Pealkiri" defaultValue={start.text} maxLength={TEXT_MAX.heading} />;
    case "text":
      return <I18nInput name={`${name}.text`} label="Tekst" defaultValue={start.text} multiline rows={4} maxLength={TEXT_MAX.text} hint="Tühi rida alustab uut lõiku." />;
    case "packs":
      return <MultiCheck name={`${name}.packIds`} label={`Vali kuni ${MAX_PACKS} pakki`} options={options.packs} defaultValues={start.packIds} hint="Kirjas on iga pakk oma pildi ja hinnaga. Vajutades avaneb selle paki leht." />;
    case "code":
      return (
        <SelectInput
          name={`${name}.codeId`}
          label="Sooduskood"
          defaultValue={start.codeId}
          options={[{ value: "", label: "Vali sooduskood" }, ...options.codes]}
          hint="Uue koodi saad teha lehel Sooduskoodid. Kuupäeva, milleni kood kehtib, paneb pood kirja ise."
        />
      );
    case "button":
      return (
        <>
          <I18nInput name={`${name}.label`} label="Nupu tekst" defaultValue={start.label} maxLength={TEXT_MAX.button} />
          <SelectInput name={`${name}.to`} label="Nupule vajutades avaneb" defaultValue={start.to} options={options.targets} />
        </>
      );
  }
}
