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

/** One colour per selected keyword, in an order whose neighbours stay distinct for colour-blind readers. */
export const PALETTE = ["#1d6fd1", "#c2410c", "#00806a", "#9a6a00", "#c2307a", "#6b57d6"];
