import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Mark } from "@/components/brand/logo";
import { isLocale, type Locale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { safeNext } from "@/lib/safe-next";
import { currentUser } from "@/server/session";
import { LoginForm } from "./login-form";
import styles from "./login.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").account.login.title };
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ next?: string; e?: string }>;
}) {
  const locale = (await params).locale as Locale;
  const q = await searchParams;
  const next = safeNext(q.next, routes.account(locale));
  if (await currentUser()) redirect(next);
  const t = getDict(locale).account.login;
  return (
    <div className={`sg-narrow ${styles.page}`} data-world="games">
      <h1>{t.title}</h1>
      <p className="sg-muted">{t.lead}</p>
      <LoginForm locale={locale} next={next} t={t} termsHref={routes.legal(locale, "terms")} linkError={q.e === "link"} />
      <div className={styles.hand} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="sg-card sg-card--back">
            <Mark size={30} />
          </span>
        ))}
      </div>
    </div>
  );
}
