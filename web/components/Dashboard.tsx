"use client";

import { useCallback, useEffect, useState } from "react";
import { keywordsOf } from "@/lib/derive";
import type { PeriodId, SiteData } from "@/lib/types";
import { DEFAULT_VIEW, parseView, viewSearch, type View } from "@/lib/urlstate";
import { Footer } from "./Footer";
import { CategoryBar, Header } from "./Header";
import { HowItWorks } from "./HowItWorks";
import { KeywordsTable } from "./KeywordsTable";
import { ThisWeek } from "./ThisWeek";
import { Trends } from "./Trends";

/** The picks kept in the address: read once when the page opens, written on every change. */
function useView(data: SiteData) {
  const [view, setView] = useState<View>(DEFAULT_VIEW);
  useEffect(() => {
    setView(parseView(window.location.search, data.scored, data.categories, (k) => k in data.keywords));
  }, [data]);
  const update = useCallback((next: Partial<View>) => {
    setView((old) => {
      const merged = { ...old, ...next };
      window.history.replaceState(null, "", `${window.location.pathname}${viewSearch(merged)}${window.location.hash}`);
      return merged;
    });
  }, []);
  return [view, update] as const;
}

export function Dashboard({ data }: { data: SiteData }) {
  const latest = data.scored[data.scored.length - 1];
  const [view, update] = useView(data);
  const picked = view.keywords ?? keywordsOf(data, view.category).slice(0, 4);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <Header data={data} />
      <CategoryBar categories={data.categories} value={view.category} onChange={(c) => update({ category: c, keywords: null })} />
      <main>
        <ThisWeek data={data} week={view.week ?? latest} latest={latest} category={view.category}
          onWeek={(w) => update({ week: w === latest ? null : w })} />
        <Trends data={data} category={view.category} keywords={picked} period={view.period}
          onKeywords={(keywords) => update({ keywords })} onPeriod={(period: PeriodId) => update({ period })} />
        <KeywordsTable data={data} week={view.week ?? latest} category={view.category} />
        <HowItWorks />
      </main>
      <Footer />
    </div>
  );
}
