import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { creatorLink, getCreator } from "@/domain/admin/creators";
import { creatorSalesReport } from "@/domain/admin/reports";
import { CopyText } from "@/components/admin/copy-text";
import { Badge, PageHead, ui } from "@/components/admin/ui";
import { serverEnv } from "@/server/env";
import { adminPage } from "../../_lib/guard";
import { CreatorForm } from "../creator-form";
import { ReportTable } from "../report-table";

export const metadata: Metadata = { title: "Looja" };

export default async function CreatorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/creators/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const db = getDb();
  const [creator, report] = await Promise.all([getCreator(db, id), creatorSalesReport(db, { creatorId: id })]);
  if (!creator) notFound();
  const link = creatorLink(serverEnv().SITE_URL, creator.slug);
  return (
    <>
      <PageHead
        title={creator.name}
        crumb={{ href: "/admin/creators", label: "Loojad" }}
        badge={creator.active ? <Badge tone="ok">Aktiivne</Badge> : <Badge tone="off">Väljas</Badge>}
      />
      <div className="sg-panel" style={{ marginBottom: "1rem" }}>
        <span className={ui.label}>Looja link</span>
        <div style={{ maxWidth: 560, marginTop: "0.3rem" }}>
          <CopyText value={link} />
        </div>
        <p className={ui.hint} style={{ marginTop: "0.4rem" }}>
          Lingi kaudu tulnud ostud ja looja sooduskoodiga ostud lähevad selle looja arvele.
        </p>
      </div>
      <div className="sg-panel">
        <CreatorForm creator={creator} />
      </div>

      <section className={ui.section}>
        <div className={ui.sectionHead}>
          <h2>Müük kuude kaupa</h2>
          <span className={ui.row}>
            <a className="sg-btn sg-btn--ghost" href={`/admin/api/creator-report?creator=${creator.id}`}>
              Laadi alla CSV
            </a>
            <Link className={ui.small} href="/admin/creators/report">
              Kõigi loojate aruanne →
            </Link>
          </span>
        </div>
        <ReportTable report={report} showCreator={false} />
        <p className={ui.hint} style={{ marginTop: "0.5rem" }}>
          Ainult makstud tellimused (tagastatud ei lähe arvesse). Kuu on maksmise aeg Tallinna aja järgi. Vahendustasu arvutatakse looja praeguse protsendiga ja
          ümardatakse sendini iga rea kaupa.
        </p>
      </section>
    </>
  );
}
