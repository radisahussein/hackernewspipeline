"use client";

import { useState } from "react";
import { weekTable } from "@/lib/derive";
import { day } from "@/lib/format";
import type { SiteData } from "@/lib/types";
import { Section } from "./ThisWeek";

function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(1, ...values);
  const step = 72 / Math.max(1, values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(22 - (v / max) * 20).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 72 24" width="72" height="24" role="img" aria-label={`Stories per week, last ${values.length} weeks: ${values.join(", ")}`}>
      <polyline points={points} fill="none" stroke="#c2410c" strokeWidth="1.5" />
    </svg>
  );
}

type SortKey = "keyword" | "stories" | "change" | "hype";

export function KeywordsTable({ data, week, category }: { data: SiteData; week: string; category: string }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "stories", desc: true });
  const base = weekTable(data, week, category);
  const rows = [...base].sort((a, b) => {
    const order = sort.key === "keyword" ? a.keyword.localeCompare(b.keyword) : a[sort.key] - b[sort.key];
    return (sort.desc ? -order : order) || a.keyword.localeCompare(b.keyword);
  });
  const head = (key: SortKey, label: string, align = "text-right") => (
    <th scope="col" className={`py-2 ${align}`} aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button type="button" onClick={() => setSort({ key, desc: sort.key === key ? !sort.desc : key !== "keyword" })}
        className="font-semibold hover:text-accent">
        {label}
        {sort.key === key ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );
  return (
    <Section id="keywords" title="All keywords" aside={<span className="num text-sm text-muted">{rows.length} keywords, week of {day(week)}</span>}>
      <div className="overflow-x-auto">
        <table className="num w-full min-w-[640px] text-sm">
          <thead className="border-b border-ink text-left">
            <tr>
              {head("keyword", "Keyword", "text-left")}
              <th scope="col" className="py-2 text-left font-semibold">Category</th>
              {head("stories", "Stories")}
              {head("change", "Change vs last week")}
              <th scope="col" className="py-2 pl-4 text-left font-semibold">12-week trend</th>
              {head("hype", "Hype")}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.keyword} className="border-b border-rule">
                <th scope="row" className="py-1.5 text-left font-medium">{r.keyword}</th>
                <td className="text-muted">{r.category}</td>
                <td className="text-right">{r.stories}</td>
                <td className={`text-right ${r.change > 0 ? "text-rise" : r.change < 0 ? "text-fall" : "text-muted"}`}>
                  {r.change > 0 ? `+${r.change}` : r.change < 0 ? `-${Math.abs(r.change)}` : "0"}
                </td>
                <td className="pl-4"><Sparkline values={r.trend} /></td>
                <td className="text-right">{Math.round(r.hype)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
