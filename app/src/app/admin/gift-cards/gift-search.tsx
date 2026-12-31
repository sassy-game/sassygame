"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ServerSearch } from "@/components/admin/server-search";
import ui from "@/components/admin/admin.module.css";
import { findGiftCardAction } from "../_actions/gift-cards";
import { looksLikeGiftCode } from "./gift-code";

/** The gift cards' search. A code is as good as money, so it never goes into the address: the card opens by its id. */
export function GiftSearch({ value }: { value: string }) {
  const router = useRouter();
  const [note, setNote] = useState<string | null>(null);
  const asked = useRef("");

  const take = (q: string) => {
    const code = looksLikeGiftCode(q);
    asked.current = q;
    setNote(code === "part" ? "Kirjuta või kleebi terve kood." : null);
    if (code === "whole")
      void findGiftCardAction(q)
        .catch(() => null)
        .then((r) => {
          if (asked.current !== q) return;
          if (r?.ok && r.value) router.push(`/admin/gift-cards?card=${r.value}#kinkekaart-${r.value}`);
          else setNote(r?.ok ? "Sellise koodiga kinkekaarti ei leitud." : "Otsing ei õnnestunud. Proovi uuesti.");
        });
    return code !== null;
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
