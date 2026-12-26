// Server configuration from process.env. Only DATABASE_URL is required in production; everything else has a safe
// default or switches a feature off when unset. Values are never logged: a missing variable is named, never shown.
// The full list with explanations is in .env.example.

export const LOCAL_DATABASE_URL = "postgres://postgres:postgres@localhost:5436/sassygame";

const OPTIONAL = [
  "RESEND_API_KEY",
  "MAIL_DAILY_CAP",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET",
  "MONTONIO_ENV",
  "MONTONIO_ACCESS_KEY",
  "MONTONIO_SECRET_KEY",
  "MONTONIO_REFERENCE_PREFIX",
  "PAYMENT_PROVIDER",
  "SITE_GATE",
  "CRON_SECRET",
  "TELEGRAM_BOT_TOKEN",
  "TELEGRAM_CHAT_ID",
] as const;

type Optional = (typeof OPTIONAL)[number];

export type ServerEnv = {
  DATABASE_URL: string;
  /** The site's own address, without a trailing slash. */
  SITE_URL: string;
  /** Lowercased addresses that may open /admin. */
  ADMIN_EMAILS: string[];
  MAIL_FROM: string;
  production: boolean;
  onVercel: boolean;
} & Partial<Record<Optional, string>>;

const blank = (v: string | undefined) => v === undefined || v.trim() === "";

function siteUrl(source: NodeJS.ProcessEnv): string {
  const own = source.SITE_URL?.trim();
  if (own) return own.replace(/\/+$/, "");
  const vercel = source.VERCEL_PROJECT_PRODUCTION_URL?.trim() || source.VERCEL_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3100";
}

let cached: ServerEnv | undefined;

/** Reads and checks the environment once. Throws in production when DATABASE_URL is missing or malformed. */
export function serverEnv(source: NodeJS.ProcessEnv = process.env, production = source.NODE_ENV === "production"): ServerEnv {
  if (cached && source === process.env) return cached;
  let databaseUrl = source.DATABASE_URL?.trim();
  if (!databaseUrl) {
    if (production && source.NEXT_PHASE !== "phase-production-build") throw new Error("Missing environment variable: DATABASE_URL");
    databaseUrl = LOCAL_DATABASE_URL;
  }
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) throw new Error("DATABASE_URL is not a postgres:// URL");

  const env: ServerEnv = {
    DATABASE_URL: databaseUrl,
    SITE_URL: siteUrl(source),
    ADMIN_EMAILS: (source.ADMIN_EMAILS ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
    MAIL_FROM: source.MAIL_FROM?.trim() || "SASSYGAME <hello@sassygame.diipsolutions.eu>",
    production,
    onVercel: !blank(source.VERCEL),
  };
  for (const key of OPTIONAL) if (!blank(source[key])) env[key] = source[key]!.trim();
  if (source === process.env) cached = env;
  return env;
}

/** For tests: forget the cached environment. */
export function resetServerEnv() {
  cached = undefined;
}
