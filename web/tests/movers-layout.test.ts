import { describe, expect, test } from "vitest";
import { layout } from "@/components/MoversChart";
import type { Mover } from "@/lib/derive";

const mover = (change: number, label: string): Mover => ({ keyword: label, change, stories: 0, previous: 0, label });

describe("movers layout", () => {
  test("a riser and a faller share the width so both labels fit beside their bars", () => {
    // 10-character labels take 6 + 66 = 72px: 100 + 5s + 72 + 10s + 72 = 400 gives s = 10.4.
    const { scale, zero } = layout([mover(10, "0123456789"), mover(-5, "0123456789")], 400, 100);
    expect([scale, zero]).toEqual([expect.closeTo(10.4, 5), expect.closeTo(224, 5)]);
  });

  test("a long label on a short bar does not shrink the longest bar", () => {
    // The 8-character label needs 6 + 52.8px: (400 - 100 - 6 - 58.8) / 20 = 11.76. The 15-character label
    // on the 2-story bar needs 105px and fits at that scale: 100 + 6 + 2 * 11.76 + 105 < 400.
    const { scale } = layout([mover(20, "01234567"), mover(2, "012345678901234")], 400, 100);
    expect(scale).toBeCloseTo(11.76, 5);
  });

  test("with no fallers the zero line sits just right of the names", () => {
    expect(layout([mover(10, "0123456789")], 400, 100).zero).toBe(106);
  });

  test("every faller is checked, not only the first", () => {
    // Against the 10-story riser (72px): the 20-story faller with an 8-character label (58.8px) gives
    // (400 - 100 - 58.8 - 72) / 30 = 5.64; the 2-story faller with a 15-character label (105px) allows 10.25.
    const { scale } = layout([mover(-2, "012345678901234"), mover(-20, "01234567"), mover(10, "0123456789")], 400, 100);
    expect(scale).toBeCloseTo(5.64, 5);
  });
});
