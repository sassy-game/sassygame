"use client";

import type { ReactNode } from "react";
import type { ActionResult } from "./action-result";
import { AdminForm } from "./admin-form";

/** Told to the window when a letter's settings are saved: the picture of the letter beside them is drawn again. */
export const MAIL_SETTINGS_SAVED = "sg:mail-settings";

/** A letter's settings (on or off, the days, the discount): an autosave form that also moves the letter's picture along. */
export function MailSettingsForm({ action, children }: { action: (fd: FormData) => Promise<ActionResult>; children: ReactNode }) {
  return (
    <AdminForm
      autosave
      action={async (fd) => {
        const r = await action(fd);
        if (r?.ok) window.dispatchEvent(new Event(MAIL_SETTINGS_SAVED));
        return r;
      }}
    >
      {children}
    </AdminForm>
  );
}
