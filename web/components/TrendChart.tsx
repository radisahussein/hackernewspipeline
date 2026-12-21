"use client";

import { useState } from "react";
import { day } from "@/lib/format";
import type { TrendSeries } from "@/lib/derive";

const W = 800;
const H = 340;
const M = { top: 12, right: 16, bottom: 28, left: 44 };

function niceMax(v: number): number {
  const step = 10 ** Math.floor(Math.log10(Math.max(v, 1)));
  return Math.ceil(v / step) * step;
}

export function TrendChart({ weeks, series, colours }: { weeks: string[]; series: TrendSeries[]; colours: string[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const last = weeks.length - 1;
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.stories)));
  const x = (i: number) => M.left + (last === 0 ? 0 : (i / last) * (W - M.left - M.right));
  const y = (v: number) => M.top + (1 - v / max) * (H - M.top - M.bottom);
  const ticks = [0, 1, 2, 3, 4].map((t) => Math.round((max * t) / 4));
  const months = weeks.flatMap((w, i) => (i === 0 || w.slice(0, 7) !== weeks[i - 1].slice(0, 7) ? [{ i, w }] : []));
  const every = Math.ceil(months.length / 8);

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    setHover(Math.min(last, Math.max(0, Math.round(((px - M.left) / (W - M.left - M.right)) * last))));
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? last) - 1));
    else if (e.key === "ArrowRight") setHover((h) => Math.min(last, (h ?? last) + 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };

  return (
    <div className="relative mt-6">
      <div className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {series.map((s, k) => (
          <span key={s.keyword} className="flex items-center gap-2">
            <span className="h-0.5 w-5" style={{ background: colours[k] }} />{s.keyword}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" tabIndex={0} role="img" onPointerMove={move} onPointerLeave={() => setHover(null)}
        onKeyDown={key} onBlur={() => setHover(null)}
        aria-label={`Line chart of stories per week for ${series.map((s) => s.keyword).join(", ")}, one line per keyword. Use the arrow keys to read a week.`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="#e4e1d5" />
            <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5f5b52">{t}</text>
          </g>
        ))}
        {months.filter((_, n) => n % every === 0).map(({ i, w }) => (
          <text key={w} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#5f5b52">
            {day(w).slice(day(w).indexOf(" ") + 1)}
          </text>
        ))}
        {series.map((s, k) => (
          <g key={s.keyword}>
            <polyline fill="none" stroke={colours[k]} strokeWidth="2" strokeLinejoin="round"
              points={s.stories.slice(0, last).map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
            <circle cx={x(last)} cy={y(s.stories[last])} r="4" fill="#f6f6ef" stroke={colours[k]} strokeWidth="2" />
          </g>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={H - M.bottom} stroke="#1c1a17" strokeDasharray="3 3" />
            {series.map((s, k) => <circle key={s.keyword} cx={x(hover)} cy={y(s.stories[hover])} r="4" fill={colours[k]} />)}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div role="status" className="num pointer-events-none absolute top-8 border border-ink bg-paper px-3 py-2 text-xs shadow"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: hover > last / 2 ? "translateX(calc(-100% - 12px))" : "translateX(12px)" }}>
          <p className="font-semibold">Week of {day(weeks[hover])}{hover === last ? " (in progress)" : ""}</p>
          {series.map((s, k) => (
            <p key={s.keyword} style={{ color: colours[k] }}>{s.keyword}: {s.stories[hover]} stories, hype {Math.round(s.hype[hover])}</p>
          ))}
        </div>
      )}
    </div>
  );
}
