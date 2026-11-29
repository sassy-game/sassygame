import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { fmtDate, fmtDateTime } from "@/domain/admin/form";
import { searchUsers } from "@/domain/admin/users";
import { Empty, PageHead, ui } from "@/components/admin/ui";
import { adminPage } from "../_lib/guard";

export const metadata: Metadata = { title: "Kasutajad" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await adminPage("/admin/users"))) return null;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 200) : "";
  const rows = await searchUsers(getDb(), q || undefined);
  return (
    <>
      <PageHead title="Kasutajad" />
      {sp.deleted === "1" ? <p className="sg-note">Konto kustutati. Tellimused jäid alles koos e-postiga.</p> : null}
      <form className={ui.filters} method="get" role="search">
        <div className={`sg-field ${ui.grow}`} style={{ marginBottom: 0 }}>
          <label htmlFor="u-q">Otsi e-posti järgi</label>
          <input id="u-q" name="q" type="search" className="sg-input" defaultValue={q} placeholder="nimi@näide.ee" />
        </div>
        <button className="sg-btn sg-btn--ghost" type="submit">
          Otsi
        </button>
        {q ? (
          <Link className={ui.small} href="/admin/users">
            Tühista otsing
          </Link>
        ) : null}
      </form>
      <p className={ui.hint} style={{ marginBottom: "0.5rem" }}>
        {q ? `Leitud ${rows.length}${rows.length === 50 ? "+ (näitan 50)" : ""}.` : "Viimased 50 kontot."}
      </p>
      <div className={ui.tableWrap}>
        {rows.length ? (
          <table className={ui.table}>
            <thead>
              <tr>
                <th>E-post</th>
                <th>Konto loodud</th>
                <th>Viimati nähtud</th>
                <th>Keel</th>
                <th className={ui.num}>Pakke</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ user, owned }) => (
                <tr key={user.id}>
                  <td>
                    <Link href={`/admin/users/${user.id}`} style={{ fontWeight: 600 }}>
                      {user.email}
                    </Link>
                  </td>
                  <td className={ui.nowrap}>{fmtDate(user.createdAt)}</td>
                  <td className={ui.nowrap}>{fmtDateTime(user.lastSeenAt)}</td>
                  <td>{user.locale.toUpperCase()}</td>
                  <td className={ui.num}>{owned}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>{q ? "Sellist kontot ei leitud." : "Kontosid veel pole."}</Empty>
        )}
      </div>
    </>
  );
}
