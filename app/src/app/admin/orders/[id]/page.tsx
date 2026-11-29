import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getOrder } from "@/domain/admin/orders";
import { withParams } from "@/components/admin/lists";
import { adminPage } from "../../_lib/guard";

/** An order opens in its row in the list (docs/design/admin.md 6.10); old links land there, searched by its reference. */
export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await adminPage(`/admin/orders/${id}`))) return null;
  if (!z.uuid().safeParse(id).success) notFound();
  const row = await getOrder(getDb(), id);
  if (!row) notFound();
  redirect(`${withParams("/admin/orders", { q: row.order.reference })}#tellimus-${id}`);
}
