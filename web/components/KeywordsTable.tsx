"use client";

import { useState } from "react";
import { weekTable, type TableRow } from "@/lib/derive";
import { day, signed } from "@/lib/format";
import { tableHeadline } from "@/lib/headlines";
import type { SiteData } from "@/lib/types";
import { Section } from "./Section";

type SortKey = "keyword" | "stories" | "change" | "hype";
type Sort = { key: SortKey; desc: boolean };

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const step = 72 / Math.max(1, values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(22 - (v / max) * 20).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 72 24" width="72" height="24" role="img" aria-label={`Stories per week, last ${values.length} weeks: ${values.join(", ")}`}>
      <polyline points={points} fill="none" strokeWidth="1.5" className="stroke-accent" />
    </svg>
  );
}

function HypeBar({ value }: { value: number }) {
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-2 w-20 bg-rule" role="img" aria-label={`Hype ${Math.round(value)} out of 100`}>
        <div className="h-2 bg-accent" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
      <span className="w-8 text-right">{Math.round(value)}</span>
    </div>
  );
}

function sorted(rows: TableRow[], sort: Sort): TableRow[] {
  return [...rows].sort((a, b) => {
    const order = sort.key === "keyword" ? a.keyword.localeCompare(b.keyword) : a[sort.key] - b[sort.key];
    return (sort.desc ? -order : order) || a.keyword.localeCompare(b.keyword);
  });
}

function SortHead({ sort, name, label, onSort, align = "text-right" }: {
  sort: Sort; name: SortKey; label: string; onSort: (s: Sort) => void; align?: string;
}) {
  const current = sort.key === name;
  return (
    <th scope="col" className={`py-2 ${align}`} aria-sort={current ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button type="button" className="font-semibold hover:text-accent"
        onClick={() => onSort({ key: name, desc: current ? !sort.desc : name !== "keyword" })}>
        {label}{current ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );
}

function Row({ r }: { r: TableRow }) {
  return (
    <tr className="border-b border-rule">
      <th scope="row" className="py-1.5 text-left font-medium">{r.keyword}</th>
      <td className="text-muted">{r.category}</td>
      <td className="text-right">{r.stories}</td>
      <td className={`text-right ${r.change > 0 ? "text-rise" : r.change < 0 ? "text-fall" : "text-muted"}`}>{signed(r.change)}</td>
      <td className="pl-4"><Sparkline values={r.trend} /></td>
      <td className="pl-4"><HypeBar value={r.hype} /></td>
    </tr>
  );
}

export function KeywordsTable({ data, week, category }: { data: SiteData; week: string; category: string }) {
  const [sort, setSort] = useState<Sort>({ key: "stories", desc: true });
  const base = weekTable(data, week, category);
  return (
    <Section id="keywords" kicker={`All ${base.length} keywords · week of ${day(week)}`} title={tableHeadline(base)}>
      <div className="overflow-x-auto" tabIndex={0} aria-label="Keyword table, scrolls sideways">
        <table className="num w-full min-w-[680px] text-sm">
          <thead className="border-b border-ink text-left">
            <tr>
              <SortHead sort={sort} name="keyword" label="Keyword" onSort={setSort} align="text-left" />
              <th scope="col" className="py-2 text-left font-semibold">Category</th>
              <SortHead sort={sort} name="stories" label="Stories" onSort={setSort} />
              <SortHead sort={sort} name="change" label="Change vs last week" onSort={setSort} />
              <th scope="col" className="py-2 pl-4 text-left font-semibold">12-week trend</th>
              <SortHead sort={sort} name="hype" label="Hype" onSort={setSort} />
            </tr>
          </thead>
          <tbody>{sorted(base, sort).map((r) => <Row key={r.keyword} r={r} />)}</tbody>
        </table>
      </div>
    </Section>
  );
}
