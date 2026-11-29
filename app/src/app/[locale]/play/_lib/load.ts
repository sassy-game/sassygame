import { cache } from "react";
import { getDb } from "@/db/client";
import { accessTo, getPlayablePack, ownedPackIds, scenariosOf } from "@/domain/packs";
import { currentUser } from "@/server/session";
import { savedPosition } from "./data";

/**
 * A pack to play, for this request: the pack (archived ones for their buyers, drafts only for admins), what the visitor may play of it and where a
 * signed-in player stopped. Null when there is no such pack. Cached per request (metadata and page share it).
 */
export const loadPlay = cache(async (slug: string) => {
  const user = await currentUser();
  const db = getDb();
  const pack = await getPlayablePack(db, slug, user);
  if (!pack) return null;
  const [owned, saved] = await Promise.all([ownedPackIds(db, user?.id), user ? savedPosition(db, user.id, pack.id) : Promise.resolve(null)]);
  const access = accessTo(pack, owned, { admin: user?.isAdmin });
  return { user, pack, access, saved };
});

export const loadScenarios = cache(async (packId: string) => scenariosOf(getDb(), packId));
