"use client";

import { useSyncExternalStore } from "react";

// The admin's phone layout (admin.module.css switches at the same width): tab bar, sheets, the card composer.

const PHONE = "(max-width: 767px)";
const subscribe = (fn: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
};

/** True on a phone-sized screen (false on the server and in the first render). */
export const usePhoneLayout = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );
