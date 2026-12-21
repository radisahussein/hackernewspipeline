/** Give each selected keyword a palette slot it keeps while it stays selected, so adding or
 * removing a keyword never repaints the others. */
export function colourSlots(previous: Record<string, number>, selected: string[], size: number): Record<string, number> {
  const slots = Object.fromEntries(Object.entries(previous).filter(([k]) => selected.includes(k)));
  for (const keyword of selected) {
    if (keyword in slots) continue;
    const used = new Set(Object.values(slots));
    slots[keyword] = [...Array(size).keys()].find((s) => !used.has(s))!;
  }
  return slots;
}

export const SLOTS = 6;

/** The colour of a palette slot: a CSS variable, so light and dark each get their own. */
export function slotColour(slot: number): string {
  return `var(--s${slot})`;
}
