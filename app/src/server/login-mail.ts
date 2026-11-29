import type { Locale } from "@/i18n/config";
import { mailHtml, type Mail } from "./mail";

const TEXT = {
  et: {
    subject: "Sinu SASSYGAME sisselogimiskood",
    heading: "Logi sisse",
    intro: "Vajuta nupule või sisesta see kood avatud lehel. Kood ja link kehtivad 30 minutit ning töötavad ühe korra.",
    button: "Logi sisse",
    ignore: "Kui sa ei palunud sisselogimist, võid selle kirja lihtsalt kustutada.",
    footer: "SASSYGAME · ainult 18+",
  },
  en: {
    subject: "Your SASSYGAME sign-in code",
    heading: "Sign in",
    intro: "Tap the button, or type this code on the page you have open. The code and link work once, for 30 minutes.",
    button: "Sign in",
    ignore: "If you did not ask to sign in, you can simply delete this e-mail.",
    footer: "SASSYGAME · 18+ only",
  },
  ru: {
    subject: "Ваш код входа в SASSYGAME",
    heading: "Вход",
    intro: "Нажмите на кнопку или введите этот код на открытой странице. Код и ссылка действуют 30 минут и срабатывают один раз.",
    button: "Войти",
    ignore: "Если вы не запрашивали вход, просто удалите это письмо.",
    footer: "SASSYGAME · только 18+",
  },
} satisfies Record<Locale, Record<string, string>>;

export function loginMail(to: string, locale: Locale, link: string, code: string): Mail {
  const t = TEXT[locale];
  return {
    to,
    subject: `${t.subject}: ${code}`,
    text: `${t.heading}\n\n${t.intro}\n\n${code}\n\n${link}\n\n${t.ignore}\n\n${t.footer}`,
    html: mailHtml({ heading: t.heading, paragraphs: [t.intro], button: { label: t.button, href: link }, code, footer: `${t.ignore} ${t.footer}` }),
  };
}
