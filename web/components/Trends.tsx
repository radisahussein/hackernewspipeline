"use client";

import { useRef } from "react";
import { keywordsOf, topStories, trend } from "@/lib/derive";
import { trendHeadline } from "@/lib/headlines";
import { colourSlots, SLOTS, slotColour } from "@/lib/slots";
import { PERIODS, type PeriodId, type SiteData } from "@/lib/types";
import { KeywordPicker } from "./KeywordPicker";
import { Section } from "./Section";
import { TrendChart } from "./TrendChart";
import { NumbersTable, TopStories } from "./TrendTables";

const PERIOD_LABELS: Record<PeriodId, string> = { "3m": "3 months", "6m": "6 months", "1y": "1 year", all: "All" };

function PeriodBar({ period, onPeriod }: { period: PeriodId; onPeriod: (p: PeriodId) => void }) {
  return (
    <fieldset className="flex flex-wrap gap-2" aria-label="Period">
      {(Object.keys(PERIODS) as PeriodId[]).map((p) => (
        <button key={p} type="button" aria-pressed={period === p} onClick={() => onPeriod(p)}
          className={`border border-ink px-3 py-1 text-sm ${period === p ? "bg-ink text-paper" : "hover:bg-rule"}`}>
          {PERIOD_LABELS[p]}
        </button>
      ))}
    </fieldset>
  );
}

export function Trends({ data, category, keywords, period, onKeywords, onPeriod }: {
  data: SiteData; category: string; keywords: string[]; period: PeriodId;
  onKeywords: (k: string[]) => void; onPeriod: (p: PeriodId) => void;
}) {
  const slots = useRef<Record<string, number>>({});
  slots.current = colourSlots(slots.current, keywords, SLOTS);
  const options = keywordsOf(data, category);
  const { weeks, series } = trend(data, keywords, period);
  const picker = <KeywordPicker keywords={keywords} options={options} slots={slots.current} onChange={onKeywords} />;
  const kicker = `Trends · ${PERIOD_LABELS[period].toLowerCase()}`;
  if (keywords.length === 0) {
    return (
      <Section id="trends" kicker={kicker} title="Pick one or more keywords to see their weekly trend" aside={<PeriodBar period={period} onPeriod={onPeriod} />}>
        {picker}
        <button type="button" className="mt-4 underline" onClick={() => onKeywords(options.slice(0, 4))}>Reset</button>
      </Section>
    );
  }
  return (
    <Section id="trends" kicker={kicker} title={trendHeadline(weeks, series, data.scored[data.scored.length - 1])}
      aside={<PeriodBar period={period} onPeriod={onPeriod} />}>
      {picker}
      <TrendChart weeks={weeks} series={series} colours={keywords.map((k) => slotColour(slots.current[k]))} />
      <p className="mt-1 text-sm text-muted">Hollow points: the week in progress. Point at a week, or use the arrow keys, for its numbers.</p>
      <NumbersTable weeks={weeks} series={series} />
      <TopStories stories={topStories(data, keywords, period)} keywords={keywords} />
    </Section>
  );
}
