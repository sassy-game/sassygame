import { pageLocale } from "../store/_shared/locale";
import { WorldPage, worldMetadata } from "../store/_shared/world-page";

export const generateMetadata = ({ params }: { params: Promise<{ locale: string }> }) => worldMetadata(params, "questions");

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  return <WorldPage locale={await pageLocale(params)} world="questions" />;
}
