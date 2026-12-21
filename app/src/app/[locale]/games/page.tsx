import { pageLocale } from "../store/_shared/locale";
import { WorldPage, worldMetadata } from "../store/_shared/world-page";

export const generateMetadata = ({ params }: { params: Promise<{ locale: string }> }) => worldMetadata(params, "games");

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <WorldPage locale={await pageLocale(params)} world="games" search={await searchParams} />;
}
