import type { WithdrawField } from "@/domain/withdrawals";

/** What was typed, given back with an answer: the form keeps it, with or without JavaScript. */
export type WithdrawTyped = { pick: string; name: string; contract: string; email: string };

export type WithdrawState = {
  fields: WithdrawField[];
  error: "rate" | "server" | null;
  typed: WithdrawTyped | null;
  /** The statement came: what it said, and whether its confirmation letter has gone out already. */
  done: { email: string; confirmed: boolean; rows: { label: string; value: string }[]; next: string } | null;
};

export const WITHDRAW_START: WithdrawState = { fields: [], error: null, typed: null, done: null };
