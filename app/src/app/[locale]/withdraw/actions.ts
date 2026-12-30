"use server";

import { headers } from "next/headers";
import { getDb } from "@/db/client";
import { DEFAULT_REFERENCE_PREFIX } from "@/domain/orders";
import { parseStatement, recordWithdrawal } from "@/domain/withdrawals";
import { isLocale, type Locale } from "@/i18n/config";
import { logFailure } from "@/server/log";
import { withdrawalNext, withdrawalRows } from "@/server/mails/letters";
import { sendWithdrawalMail } from "@/server/mails/send";
import { referencePrefix } from "@/server/payments";
import { allow, clientIp } from "@/server/ratelimit";
import type { WithdrawState, WithdrawTyped } from "./state";

/**
 * "Kinnitan taganemise": writes the statement down and sends its confirmation at once. Nobody is refused, and the answer
 * is the same whether or not the order exists. A letter that does not go out never loses the statement: the answer says
 * so, and the morning run sends it.
 */
export async function withdrawAction(locale: Locale, _prev: WithdrawState, formData: FormData): Promise<WithdrawState> {
  const word = (name: keyof WithdrawTyped) => String(formData.get(name) ?? "").slice(0, 1000);
  const typed: WithdrawTyped = { pick: word("pick"), name: word("name"), contract: word("contract"), email: word("email") };
  const failed = (error: WithdrawState["error"], fields: WithdrawState["fields"] = []): WithdrawState => ({ fields, error, typed, done: null });
  if (!isLocale(locale)) return failed("server");
  const read = parseStatement(typed);
  if (!read.ok) return failed(null, read.fields);
  try {
    const db = getDb();
    const ip = clientIp(await headers());
    if (!(await allow(db, "withdrawIp", ip))) return failed("rate");
    const { withdrawal } = await recordWithdrawal(db, read.statement, { locale, prefix: referencePrefix() ?? DEFAULT_REFERENCE_PREFIX });
    let confirmed = withdrawal.confirmedAt !== null;
    try {
      // counted the same for a buyer and a stranger, so running into it tells nothing about the order
      if (!confirmed && (await allow(db, "withdrawIpDay", ip))) confirmed = (await sendWithdrawalMail(db, withdrawal.id)) === "sent";
    } catch (e) {
      logFailure("[withdraw] the confirmation could not be sent", e);
    }
    return { fields: [], error: null, typed: null, done: { email: withdrawal.email, confirmed, rows: withdrawalRows(locale, withdrawal), next: withdrawalNext(locale, withdrawal) } };
  } catch (e) {
    logFailure("[withdraw]", e);
    return failed("server");
  }
}
