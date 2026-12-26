import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton, AdminForm } from "@/components/admin/admin-form";
import { CampaignSend } from "@/components/admin/campaign-send";
import { I18nInput } from "@/components/admin/fields";
import { KeepFresh } from "@/components/admin/keep-fresh";
import { LetterBlocks, type BlockOptions } from "@/components/admin/letter-blocks";
import css from "@/components/admin/letter-blocks.module.css";
import { MailPreview } from "@/components/admin/mail-tools";
import { SentLetter } from "@/components/admin/sent-letter";
import { Badge, PageHead, ui } from "@/components/admin/ui";
import { getDb, type Db } from "@/db/client";
import { codeState, codeValueLabel, listCodes } from "@/domain/admin/codes";
import { fmtDate } from "@/domain/admin/form";
import { packOptions } from "@/domain/admin/packs";
import { TEXT_MAX } from "@/domain/campaign-blocks";
import { getCampaign, type Campaign } from "@/domain/campaigns";
import { pick } from "@/i18n/field";
import { campaignSample } from "@/server/mails/campaign";
import {
  checkCampaignAction,
  copyCampaignAction,
  deleteCampaignAction,
  previewCampaignAction,
  proofCampaignAction,
  saveCampaignAction,
  startCampaignAction,
  stopCampaignAction,
} from "../../../_actions/campaigns";
import { adminPage } from "../../../_lib/guard";
import { WORLD_LABEL } from "../../../packs/labels";
import { CAMPAIGN_STATE, campaignTitle, justSent } from "../../info";

export const metadata: Metadata = { title: "Sinu kiri" };
// the first letters go out right after "Saada" is answered, one by one
export const maxDuration = 300;

/** A letter the owner writes herself (canvas "E-mails", boards 19 and 24): put together from parts; once sent, only looked at. */
export default async function OwnLetter({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/mails/own/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const c = await getCampaign(db, id);
  if (!c) notFound();
  return c.status === "draft" ? <Draft db={db} c={c} /> : <Gone db={db} c={c} />;
}

const crumb = { href: "/admin/mails", label: "Kirjad" };

async function blockOptions(db: Db, c: Campaign): Promise<BlockOptions> {
  const [packs, codes] = await Promise.all([packOptions(db), listCodes(db)]);
  const live = packs.filter((p) => p.status === "published").map((p) => ({ value: p.id, label: pick(p.title, "et") }));
  const chosen = new Set(c.blocks.map((b) => (b.is === "code" ? b.codeId : null)));
  return {
    packs: live,
    targets: [
      { value: "store", label: "Pood" },
      { value: "bundle", label: "Kolm maailma (komplekt)" },
      { value: "giftCard", label: "Kinkekaart" },
      { value: "home", label: "Avaleht" },
      ...(["questions", "games", "room"] as const).map((w) => ({ value: w, label: WORLD_LABEL[w] })),
      ...live.map((p) => ({ value: `pack:${p.value}`, label: `Mäng: ${p.label}` })),
    ],
    codes: codes
      .filter(({ code, uses }) => codeState(code, uses) === "live" || chosen.has(code.id))
      .map(({ code, uses }) => ({ value: code.id, label: `${code.code}, ${codeValueLabel(code)} soodsam${codeState(code, uses) === "live" ? "" : " (praegu ei tööta)"}` })),
  };
}

async function Draft({ db, c }: { db: Db; c: Campaign }) {
  const [options, letter] = await Promise.all([blockOptions(db, c), campaignSample(db, c, "et")]);
  const title = campaignTitle(c);
  return (
    <>
      <PageHead title={title} crumb={crumb} lead="Pane kiri kokku osadest. Lohista osa paremasse kohta või vajuta sellele, et muuta." />
      <div className={`sg-panel ${ui.writing}`} data-editor>
        <AdminForm autosave action={saveCampaignAction.bind(null, c.id)} langSwitch>
          <div className={ui.writeSplit}>
            <div className={ui.writeFields}>
              <I18nInput
                name="subject"
                label="Kirja teema"
                defaultValue={c.subject}
                maxLength={TEXT_MAX.subject}
                autoFocus={!pick(c.subject, "et")}
                hint="Seda näeb telefonis ka teine inimene. Hoia see neutraalne."
              />
              <I18nInput name="preheader" label="Rida teema all" defaultValue={c.preheader} maxLength={TEXT_MAX.preheader} hint="Seda näeb postkastis teema järel. Võib jääda tühjaks." />
              <LetterBlocks defaultValue={c.blocks} options={options} />
            </div>
            <MailPreview initial={{ subject: letter.subject, html: letter.html }} preview={previewCampaignAction} proof={proofCampaignAction}>
              <CampaignSend check={checkCampaignAction.bind(null, c.id)} proof={proofCampaignAction} start={startCampaignAction.bind(null, c.id)} />
            </MailPreview>
          </div>
        </AdminForm>
      </div>
      <section className={ui.section} aria-labelledby="own-delete">
        <h2 id="own-delete">Kustuta mustand</h2>
        <p className={ui.hint}>Seda ei saa tagasi võtta. Kellelegi pole seda kirja veel saadetud.</p>
        <ActionButton action={deleteCampaignAction.bind(null, c.id)} variant="danger" confirm={`Kustutada mustand „${title}“ jäädavalt?`}>
          Kustuta mustand
        </ActionButton>
      </section>
    </>
  );
}

async function Gone({ db, c }: { db: Db; c: Campaign }) {
  const [et, en, ru] = await Promise.all((["et", "en", "ru"] as const).map((l) => campaignSample(db, c, l)));
  const [tone, label] = CAMPAIGN_STATE[c.status];
  const sending = c.status === "sending";
  return (
    <>
      <PageHead
        title={campaignTitle(c)}
        crumb={crumb}
        badge={<Badge tone={tone}>{label}</Badge>}
        lead={sending ? "Kiri on teel. Seda enam muuta ei saa; kes täna ei mahu, saab kirja järgmistel hommikutel." : "Saadetud kirja muuta ei saa. Tee koopia, kui tahad saata midagi sarnast."}
      >
        <ActionButton action={copyCampaignAction.bind(null, c.id)} variant="ghost">
          Tee koopia
        </ActionButton>
        {sending ? (
          <ActionButton
            action={stopCampaignAction.bind(null, c.id)}
            variant="danger"
            confirm="Peatada saatmine?"
            confirmBody="Kes kirja juba said, neile see jääb. Ülejäänutele seda kirja enam ei saadeta ja jätkata ei saa."
            confirmLabel="Peata saatmine"
          >
            Peata saatmine
          </ActionButton>
        ) : null}
      </PageHead>
      {justSent(c, new Date()) ? <KeepFresh /> : null}
      <div className={css.gone}>
        <div className="sg-panel">
          <dl className={css.plan}>
            <div>
              <dt>Saatsid</dt>
              <dd>{fmtDate(c.startedAt)}</dd>
            </div>
            <div>
              <dt>Soovis pakkumisi</dt>
              <dd>{c.recipients === 1 ? "1 inimene" : `${c.recipients} inimest`}</dd>
            </div>
            <div>
              <dt>Kirja on saanud</dt>
              <dd>{c.sentCount === 1 ? "1 inimene" : `${c.sentCount} inimest`}</dd>
            </div>
            {c.finishedAt ? (
              <div>
                <dt>{c.status === "stopped" ? "Peatatud" : "Viimased läksid"}</dt>
                <dd>{fmtDate(c.finishedAt)}</dd>
              </div>
            ) : null}
          </dl>
          <p className={ui.hint}>Kes vahepeal pakkumistest loobus, see kirja ei saa.</p>
        </div>
        <SentLetter letters={{ et, en, ru }} />
      </div>
    </>
  );
}
