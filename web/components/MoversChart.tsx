"use client";

import type { Mover } from "@/lib/derive";
import { plural } from "@/lib/format";
import { useWidth } from "@/lib/useWidth";

const ROW = 30;
const CHAR_WIDTH = 6.6;
const GAP = 6;
const MIN_SPAN = 30;

export type Layout = { zero: number; scale: number };

/** Where the zero line sits and how many pixels one story is worth: the largest scale at which every
 * value label (about 6.6px a character at 12px) fits beside its own bar, so a long label on a short
 * bar does not shrink the others. When the width cannot hold the labels, the bars shrink but keep
 * at least MIN_SPAN px across the largest rise and fall together. */
export function layout(movers: Mover[], width: number, labelWidth: number): Layout {
  const need = (m: Mover) => ({ change: Math.abs(m.change), room: GAP + m.label.length * CHAR_WIDTH });
  const falls = movers.filter((m) => m.change < 0).map(need);
  const rises = movers.filter((m) => m.change > 0).map(need);
  const none = { change: 0, room: GAP };
  const [left, right] = [falls.length ? falls : [none], rises.length ? rises : [none]];
  let scale = Infinity;
  for (const f of left) {
    for (const r of right) {
      if (f.change + r.change > 0) scale = Math.min(scale, (width - labelWidth - f.room - r.room) / (f.change + r.change));
    }
  }
  const span = Math.max(...left.map((f) => f.change)) + Math.max(...right.map((r) => r.change));
  scale = Math.max(scale, MIN_SPAN / span);
  return { scale, zero: labelWidth + Math.max(...left.map((f) => f.change * scale + f.room)) };
}

export function MoversChart({ movers }: { movers: Mover[] }) {
  const [ref, width] = useWidth<HTMLDivElement>(640);
  const top = movers.reduce((a, m) => (Math.abs(m.change) > Math.abs(a.change) ? m : a));
  const labelWidth = width < 500 ? 92 : 120;
  const { zero, scale } = layout(movers, width, labelWidth);
  const height = movers.length * ROW + 8;
  return (
    <figure className="mt-4">
      <p className="mb-2">
        <strong>{top.keyword} {top.change > 0 ? "rose" : "fell"} most:</strong> {plural(top.stories, "story", "stories")}, {top.change > 0 ? "up" : "down"} from {top.previous}.
      </p>
      <div ref={ref} className="min-w-0">
        <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img"
          aria-label={`Bar chart of the change in stories vs last week for ${movers.map((m) => m.keyword).join(", ")}.`}>
          <line x1={zero} x2={zero} y1={0} y2={height} className="stroke-ink" />
          {movers.map((m, i) => {
            const w = Math.abs(m.change) * scale;
            const y = i * ROW + 4;
            const up = m.change > 0;
            return (
              <g key={m.keyword} fontSize="13">
                <text x={labelWidth - 8} y={y + 17} textAnchor="end" className="fill-ink">{m.keyword}</text>
                <rect x={up ? zero : zero - w} y={y + 3} width={w} height={ROW - 10} className={up ? "fill-rise" : "fill-fall"} />
                <text x={up ? zero + w + 6 : zero - w - 6} y={y + 17} textAnchor={up ? "start" : "end"} fontSize="12" className="fill-muted">{m.label}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </figure>
  );
}
