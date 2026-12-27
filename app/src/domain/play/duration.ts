// How long a GAME ROOM scenario takes, in minutes: shown in the list and before it starts. (Until 26.12 the players also
// had a timer with these bounds; Maria took it out.)

export type Duration = { min: number; max: number };

/** Longest a scenario may say it takes (3 hours): a typo in the admin should not promise a whole day. */
export const DURATION_CAP_MINUTES = 180;

const whole = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

/**
 * How long a scenario takes, or null when it does not say (both empty). One number alone stands for both; swapped ones
 * are put in order; everything is kept within 1..DURATION_CAP_MINUTES.
 */
export function durationOf(minMinutes: number | null | undefined, maxMinutes: number | null | undefined): Duration | null {
  let min = whole(minMinutes);
  let max = whole(maxMinutes);
  if (min === null && max === null) return null;
  min ??= max!;
  max ??= min;
  if (min > max) [min, max] = [max, min];
  const fit = (v: number) => Math.min(DURATION_CAP_MINUTES, Math.max(1, v));
  return { min: fit(min), max: fit(max) };
}
