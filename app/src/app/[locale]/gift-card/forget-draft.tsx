"use client";

import { useEffect } from "react";
import { forgetGiftDraft } from "./draft";

/** On the page that says the gift card or the present is paid for: the form starts empty the next time. */
export function ForgetGiftDraft() {
  useEffect(forgetGiftDraft, []);
  return null;
}
