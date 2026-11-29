import { redirect } from "next/navigation";
import { currentUser, type CurrentUser } from "@/server/session";

// Every admin page, server action and route handler checks the admin itself. The layout's check is not enough: a
// client-side navigation renders only the page, never the layout again, and a server action is a POST anyone can send.

export class NotAdminError extends Error {
  constructor() {
    super("not an admin");
    this.name = "NotAdminError";
  }
}

/** The signed-in admin. Signed out: to the sign-in page. Signed in but not an admin: throws NotAdminError. */
export async function requireAdmin(next = "/admin"): Promise<CurrentUser> {
  const user = await currentUser();
  if (!user) redirect(`/et/login?next=${encodeURIComponent(next)}`);
  if (!user.isAdmin) throw new NotAdminError();
  return user;
}

/**
 * For pages: the admin, or null for someone signed in who is not one (the layout shows them "no access"; the page then
 * renders nothing and reads no data). Signed out: to the sign-in page.
 */
export async function adminPage(next = "/admin"): Promise<CurrentUser | null> {
  const user = await currentUser();
  if (!user) redirect(`/et/login?next=${encodeURIComponent(next)}`);
  return user.isAdmin ? user : null;
}

/** For route handlers: the admin, or the status to answer with (401 signed out, 403 not an admin). */
export async function adminOrStatus(): Promise<CurrentUser | 401 | 403> {
  const user = await currentUser();
  if (!user) return 401;
  return user.isAdmin ? user : 403;
}
