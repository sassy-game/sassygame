import { notFound } from "next/navigation";

/** Any /<locale>/… path no page matches: the localised 404 inside the site layout. */
export default function CatchAll() {
  notFound();
}
