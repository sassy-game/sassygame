// Moving one item of an ordered list up or down. Pure.

/**
 * The ids in their new order after `id` moved one place `dir`, or null when it cannot move (not there, already first or
 * last). With `visible`, it trades places with its nearest neighbour that is visible (a filtered list): the hidden ones
 * in between keep their places.
 */
export function moveInOrder(ids: string[], id: string, dir: "up" | "down", visible?: Set<string>): string[] | null {
  const from = ids.indexOf(id);
  if (from < 0) return null;
  const step = dir === "up" ? -1 : 1;
  let to = from + step;
  while (to >= 0 && to < ids.length && visible && !visible.has(ids[to])) to += step;
  if (to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/**
 * The ids in their new order after `id` was dragged onto `target`: it takes the target's place, before it when it came
 * from below and after it when it came from above. Null when either is missing or they are the same.
 */
export function moveOnto(ids: string[], id: string, target: string): string[] | null {
  const from = ids.indexOf(id);
  const to = ids.indexOf(target);
  if (from < 0 || to < 0 || from === to) return null;
  const next = ids.filter((x) => x !== id);
  next.splice(next.indexOf(target) + (from < to ? 1 : 0), 0, id);
  return next;
}
