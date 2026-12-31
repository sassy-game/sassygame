"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import ui from "@/components/admin/admin.module.css";
import { ServerSearch } from "@/components/admin/server-search";
import { giftCodeIn } from "@/domain/gift-code";
import { findGiftCardAction } from "../_actions/gift-cards";

/** The gift cards' search. A code is as good as money, so it never goes into the address: the card opens by its id. */
export function GiftSearch({ value }: { value: string }) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const asked = useRef("");

  /** True when the words are a code and are dealt with here; false lets them go into the address as a plain search. */
  const take = async (q: string): Promise<boolean> => {
    asked.current = q;
    setNote(null);
    const found = giftCodeIn(q);
    if (!found) return false;
    if (found.kind === "part") {
      setNote("Kirjuta või kleebi terve kood.");
      return true;
    }
    const r = await findGiftCardAction(found.code).catch(() => null);
    if (asked.current !== q) return true;
    if (r?.ok && r.value) router.push(`/admin/gift-cards?card=${r.value}#kinkekaart-${r.value}`);
    // an order number or a name that only looks like a code: search for it as usual
    else if (r?.ok && !found.sure) return false;
    else setNote(r?.ok ? "Sellise koodiga kinkekaarti ei leitud." : "Otsing ei õnnestunud. Proovi uuesti.");
    return true;
  };

  return (
    <>
      <ServerSearch label="Otsi koodi, nime või e-posti järgi" placeholder="Kood, nimi või e-post" value={value} take={take} />
      <p className={ui.hint} role="status">
        {note}
      </p>
    </>
  );
}
