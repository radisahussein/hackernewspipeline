"use client";

import { useRef, useState } from "react";
import { keywordsOf, topStories, trend } from "@/lib/derive";
import { day, plural, storyUrl } from "@/lib/format";
import { colourSlots, PALETTE } from "@/lib/slots";
import { PERIODS, type PeriodId, type SiteData } from "@/lib/types";
import { Section } from "./ThisWeek";
import { TrendChart } from "./TrendChart";

const PERIOD_LABELS: Record<PeriodId, string> = { "3m": "3 months", "6m": "6 months", "1y": "1 year", all: "All" };

export function Trends({ data, category, keywords, period, onKeywords, onPeriod }: {
  data: SiteData; category: string; keywords: string[]; period: PeriodId;
  onKeywords: (k: string[]) => void; onPeriod: (p: PeriodId) => void;
}) {
  const [query, setQuery] = useState("");
  const slots = useRef<Record<string, number>>({});
  slots.current = colourSlots(slots.current, keywords, PALETTE.length);
  const options = keywordsOf(data, category);
  const matches = query ? options.filter((k) => k.toLowerCase().includes(query.toLowerCase()) && !keywords.includes(k)).slice(0, 8) : [];
  const full = keywords.length >= PALETTE.length;
  const { weeks, series } = trend(data, keywords, period);
  const stories = topStories(data, keywords, period);
  const btn = "border border-ink px-3 py-1 text-sm";

  return (
    <Section id="trends" title="Trends"
      aside={
        <fieldset className="flex gap-2" aria-label="Period">
          {(Object.keys(PERIODS) as PeriodId[]).map((p) => (
            <button key={p} type="button" aria-pressed={period === p} onClick={() => onPeriod(p)}
              className={`${btn} ${period === p ? "bg-ink text-paper" : "hover:bg-rule"}`}>
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </fieldset>
      }>
      <div className="flex flex-wrap items-center gap-2">
        {keywords.map((k) => (
          <button key={k} type="button" onClick={() => onKeywords(keywords.filter((x) => x !== k))}
            aria-label={`Remove ${k}`}
            className="flex items-center gap-2 border-2 bg-paper px-2.5 py-1 text-sm"
            style={{ borderColor: PALETTE[slots.current[k]] }}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: PALETTE[slots.current[k]] }} />
            {k} <span aria-hidden="true">×</span>
          </button>
        ))}
        <div className="relative">
          <input
            type="search" value={query} onChange={(e) => setQuery(e.target.value)} disabled={full}
            placeholder={full ? `Up to ${PALETTE.length} keywords` : "Add a keyword"} aria-label="Add a keyword"
            className="border border-ink bg-paper px-2 py-1 text-sm disabled:opacity-50"
          />
          {matches.length > 0 && (
            <ul className="absolute z-20 mt-1 w-56 border border-ink bg-paper shadow">
              {matches.map((k) => (
                <li key={k}>
                  <button type="button" className="block w-full px-3 py-1.5 text-left text-sm hover:bg-rule"
                    onClick={() => { onKeywords([...keywords, k]); setQuery(""); }}>
                    {k}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {keywords.length === 0 ? (
        <p className="mt-6">
          Pick one or more keywords to see their weekly trend.{" "}
          <button type="button" className="underline" onClick={() => onKeywords(options.slice(0, 4))}>Reset</button>
        </p>
      ) : (
        <>
          <TrendChart weeks={weeks} series={series} colours={keywords.map((k) => PALETTE[slots.current[k]])} />
          <p className="mt-1 text-sm text-muted">Hollow points: the week in progress.</p>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm">Numbers behind this chart</summary>
            <div className="mt-2 max-h-80 overflow-auto">
              <table className="num w-full text-sm">
                <thead className="sticky top-0 bg-paper text-left">
                  <tr><th scope="col" className="py-1">Week of</th>{series.map((s) => <th key={s.keyword} scope="col" className="text-right">{s.keyword}</th>)}</tr>
                </thead>
                <tbody>
                  {[...weeks.keys()].reverse().map((i) => (
                    <tr key={weeks[i]} className="border-t border-rule">
                      <th scope="row" className="py-1 text-left font-normal">{day(weeks[i])}</th>
                      {series.map((s) => <td key={s.keyword} className="text-right">{s.stories[i]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <h3 className="head mt-10 text-xl font-semibold">Top stories</h3>
          <p className="mt-1 text-sm text-muted">Most points in this period, for {keywords.join(", ")}.</p>
          <ol className="mt-4 space-y-4">
            {stories.map((s) => (
              <li key={s.id}>
                <a href={storyUrl(s.id)}>{s.title}</a>
                <br />
                <span className="num text-sm text-muted">
                  {plural(s.score, "point", "points")} · {plural(s.comments, "comment", "comments")} · {day(s.day)} · {s.keywords.join(", ")}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </Section>
  );
}
