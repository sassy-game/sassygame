import type { Metadata } from "next";
import { AdminForm } from "@/components/admin/admin-form";
import { SelectInput, TextArea, TextInput } from "@/components/admin/fields";
import { PageHead, ui } from "@/components/admin/ui";
import { GIFT_SENDER_MAX, giftSendDays } from "@/domain/gift-cards";
import { giveGiftCardAction } from "../../_actions/gift-cards";
import { adminPage } from "../../_lib/guard";

export const metadata: Metadata = { title: "Kingi kaart" };

/** "+ Kingi kaart": the owner gives a card herself. Nobody pays; the letter goes out when the button is pressed. */
export default async function GiveGiftCardPage() {
  if (!(await adminPage("/admin/gift-cards/new"))) return null;
  const days = giftSendDays();
  return (
    <>
      <PageHead
        title="Kingi kaart"
        crumb={{ href: "/admin/gift-cards", label: "Kinkekaardid" }}
        lead="Kaart, mille eest keegi ei maksa. Saaja saab koodi e-postiga ja maksab sellega poes."
      />
      <AdminForm action={giveGiftCardAction} submitLabel="Kingi ja saada kiri" inlineBar>
        <div className={ui.grid2}>
          <TextInput name="amount" label="Summa" prefix="€" inputMode="decimal" required maxLength={6} placeholder="25" />
          <TextInput name="email" type="email" inputMode="email" label="Saaja e-post" required maxLength={254} placeholder="nimi@näide.ee" />
          <TextInput name="sender" label="Kellelt" required maxLength={GIFT_SENDER_MAX} defaultValue="SASSYGAME" hint="See nimi on kirjas: „SASSYGAME kinkis sulle …“" />
          <SelectInput
            name="locale"
            label="Kirja keel"
            defaultValue="et"
            options={[
              { value: "et", label: "Eesti" },
              { value: "en", label: "Inglise" },
              { value: "ru", label: "Vene" },
            ]}
          />
          <TextArea className={ui.full} name="message" label="Sõnum saajale" rows={3} hint="Võib tühjaks jääda." />
          <TextInput name="sendOn" type="date" label="Mis päeval saata" min={days.min} max={days.max} hint="Tühi: kiri läheb teele kohe." />
          <TextInput name="note" label="Märkus endale" maxLength={300} hint="Näed ainult sina, nt „vabandus vea eest“." />
        </div>
      </AdminForm>
    </>
  );
}
