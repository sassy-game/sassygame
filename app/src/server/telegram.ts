import { serverEnv } from "./env";

// The team's Telegram chat (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID): the comment button on the review pages
// (api/design-feedback) and the few words players add after their stars (play/_lib/actions.ts). Plain text only (no
// parse_mode), so nothing a visitor types can change how the message looks.

export type TelegramResult = "ok" | "not_configured" | "failed";

export function telegramConfigured(): boolean {
  const env = serverEnv();
  return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
}

/** Sends one message to the chat. `where` names the sender in the log; the address holds the token, so only a status is logged. */
export async function sendTelegram(text: string, where: string): Promise<TelegramResult> {
  const env = serverEnv();
  const token = env.TELEGRAM_BOT_TOKEN;
  const chat = env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return "not_configured";
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      console.error(`${where}: Telegram answered`, r.status);
      return "failed";
    }
    return "ok";
  } catch (e) {
    console.error(`${where}: Telegram not reached`, e instanceof Error ? e.name : "");
    return "failed";
  }
}
