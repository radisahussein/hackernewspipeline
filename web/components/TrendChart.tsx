"use client";

import { useState } from "react";
import type { TrendSeries } from "@/lib/derive";
import { day } from "@/lib/format";
import { useWidth } from "@/lib/useWidth";
import { ChartTooltip } from "./ChartTooltip";

const LABEL_GAP = 14;

function niceMax(v: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  return Math.ceil(v / step) * step;
}

/** Vertical positions for the names at the line ends: each at its line's end, pushed apart so none overlap, and the group kept between top and bottom. */
export function spreadLabels(ys: number[], gap: number, top: number, bottom: number): number[] {
  const order = ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]);
  const placed: number[] = [];
  for (const [y] of order) placed.push(placed.length ? Math.max(y, placed[placed.length - 1] + gap) : Math.max(y, top));
  for (let n = placed.length - 1; n >= 0; n--) placed[n] = Math.min(placed[n], n === placed.length - 1 ? bottom : placed[n + 1] - gap);
  const result: number[] = [];
  order.forEach(([, i], n) => (result[i] = placed[n]));
  return result;
}

function useHover(last: number) {
  const [hover, setHover] = useState<number | null>(null);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? last) - 1));
    else if (e.key === "ArrowRight") setHover((h) => Math.min(last, (h ?? last) + 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };
  return { hover, setHover, key };
}

type AxesProps = { ticks: number[]; months: { i: number; w: string }[]; every: number; y: (v: number) => number; x: (i: number) => number; left: number; right: number; bottom: number };

function Axes({ ticks, months, every, y, x, left, right, bottom }: AxesProps) {
  return (
    <>
      {ticks.map((t) => (
        <g key={t} fontSize="11">
          <line x1={left} x2={right} y1={y(t)} y2={y(t)} className="stroke-grid" />
          <text x={left - 6} y={y(t) + 4} textAnchor="end" className="fill-muted">{t}</text>
        </g>
      ))}
      {months.filter((_, n) => n % every === 0).map(({ i, w }) => (
        <text key={w} x={x(i)} y={bottom} textAnchor="middle" fontSize="11" className="fill-muted">
          {day(w).slice(day(w).indexOf(" ") + 1)}
        </text>
      ))}
    </>
  );
}

export function TrendChart({ weeks, series, colours }: { weeks: string[]; series: TrendSeries[]; colours: string[] }) {
  const [ref, width] = useWidth<HTMLDivElement>(800);
  const narrow = width < 500;
  const H = narrow ? 280 : 340;
  const M = { top: 12, right: narrow ? 84 : 110, bottom: 28, left: narrow ? 30 : 40 };
  const last = weeks.length - 1;
  const { hover, setHover, key } = useHover(last);
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.stories)));
  const x = (i: number) => M.left + (last === 0 ? 0 : (i / last) * (width - M.left - M.right));
  const y = (v: number) => M.top + (1 - v / max) * (H - M.top - M.bottom);
  const ticks = [...new Set([0, 1, 2, 3, 4].map((t) => Math.round((max * t) / 4)))];
  const months = weeks.flatMap((w, i) => (i === 0 || w.slice(0, 7) !== weeks[i - 1].slice(0, 7) ? [{ i, w }] : []));
  const every = Math.ceil(months.length / Math.max(2, Math.floor(width / 90)));
  // The week in progress is only partly counted, so the solid line ends one week earlier.
  const names = spreadLabels(series.map((s) => y(s.stories[Math.max(0, last - 1)])), LABEL_GAP, M.top + 4, H - M.bottom);
  const short = (name: string) => (narrow && name.length > 11 ? `${name.slice(0, 10)}…` : name);

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setHover(Math.min(last, Math.max(0, Math.round(((e.clientX - box.left - M.left) / (width - M.left - M.right)) * last))));
  };

  return (
    <div ref={ref} className="relative mt-6">
      <svg viewBox={`0 0 ${width} ${H}`} width={width} height={H} tabIndex={0} role="img" onPointerMove={move}
        onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}
        aria-label={`Line chart of stories per week for ${series.map((s) => s.keyword).join(", ")}, one line per keyword. Use the arrow keys to read a week.`}>
        <Axes ticks={ticks} months={months} every={every} y={y} x={x} left={M.left} right={width - M.right} bottom={H - 8} />
        {series.map((s, k) => (
          <g key={s.keyword}>
            <polyline fill="none" strokeWidth="2" strokeLinejoin="round" style={{ stroke: colours[k] }}
              points={s.stories.slice(0, last).map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
            <circle cx={x(last)} cy={y(s.stories[last])} r="4" strokeWidth="2" className="fill-paper" style={{ stroke: colours[k] }} />
            <text x={x(last) + 9} y={names[k] + 4} fontSize={narrow ? 11 : 12} fontWeight="600" style={{ fill: colours[k] }}>{short(s.keyword)}</text>
          </g>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={H - M.bottom} strokeDasharray="3 3" className="stroke-ink" />
            {series.map((s, k) => <circle key={s.keyword} cx={x(hover)} cy={y(s.stories[hover])} r="4" style={{ fill: colours[k] }} />)}
          </g>
        )}
      </svg>
      {hover !== null && <ChartTooltip weeks={weeks} index={hover} series={series} colours={colours} left={x(hover)} />}
    </div>
  );
}
