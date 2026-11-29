import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getCode } from "@/domain/admin/codes";
import { creatorOptions } from "@/domain/admin/creators";
import { ActionButton } from "@/components/admin/admin-form";
import { PageHead, ui } from "@/components/admin/ui";
import { deleteCodeAction } from "../../_actions/sales";
import { adminPage } from "../../_lib/guard";
import { CodeForm } from "../code-form";

export const metadata: Metadata = { title: "Sooduskood" };

export default async function CodePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/codes/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [row, creators] = await Promise.all([getCode(db, id), creatorOptions(db)]);
  if (!row) notFound();
  return (
    <>
      <PageHead title={row.code.code} crumb={{ href: "/admin/codes", label: "Sooduskoodid" }}>
        <span className={`${ui.small} ${ui.muted}`}>
          Kasutatud {row.uses} korda{row.code.maxUses !== null ? ` / ${row.code.maxUses}` : ""} (makstud tellimused)
        </span>
      </PageHead>
      <div className="sg-panel">
        <CodeForm code={row.code} creators={creators} />
      </div>
      <section className={ui.section}>
        <p className={ui.hint}>Kustutamisel jääb koodi tekst varasematele tellimustele alles.</p>
        <ActionButton action={deleteCodeAction.bind(null, row.code.id)} variant="danger" confirm={`Kustutada kood ${row.code.code}?`}>
          Kustuta kood
        </ActionButton>
      </section>
    </>
  );
}
