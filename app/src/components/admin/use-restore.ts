import { useEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";
import { RESTORE_EVENT, type RestoreDetail } from "./unsaved-store";

/**
 * For a field that shows its value from React's state (a picture, a switch's words, a list of rows): told when values
 * kept on this device go back into the form around `ref`, before they are put into its inputs. `values(name)` gives the
 * kept values of a name (none for a switch that was off), or null when it was changed by hand since and stays as it is.
 */
export function useRestore(ref: RefObject<Element | null>, take: (values: (name: string) => string[] | null, entries: [string, string][]) => void) {
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const on = (e: Event) => {
      const { entries, skip } = (e as CustomEvent<RestoreDetail>).detail;
      const values = (name: string) => (skip.has(name) ? null : entries.filter(([k]) => k === name).map(([, v]) => v));
      // drawn at once: the texts go into the inputs right after this
      flushSync(() => latest.current(values, entries));
    };
    form.addEventListener(RESTORE_EVENT, on);
    return () => form.removeEventListener(RESTORE_EVENT, on);
  }, [ref]);
}
