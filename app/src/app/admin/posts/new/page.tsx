import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { packOptions } from "@/domain/admin/packs";
import { PageHead } from "@/components/admin/ui";
import { adminPage } from "../../_lib/guard";
import { PostForm } from "../post-form";

export const metadata: Metadata = { title: "Uus artikkel" };

export default async function NewPostPage() {
  if (!(await adminPage("/admin/posts/new"))) return null;
  const packs = await packOptions(getDb());
  return (
    <>
      <PageHead title="Uus artikkel" crumb={{ href: "/admin/posts", label: "Ajakiri" }} />
      <div className="sg-panel">
        <PostForm post={null} packs={packs} />
      </div>
    </>
  );
}
