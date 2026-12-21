"use client";

import { useCallback, useEffect, useState } from "react";
import { keywordsOf } from "@/lib/derive";
import { day } from "@/lib/format";
import type { PeriodId, SiteData } from "@/lib/types";
import { DEFAULT_VIEW, parseView, viewSearch, type View } from "@/lib/urlstate";
import { HowItWorks } from "./HowItWorks";
import { KeywordsTable } from "./KeywordsTable";
import { ThisWeek } from "./ThisWeek";
import { Trends } from "./Trends";

const REPO_URL = "https://github.com/radisahussein/hackernewspipeline";

export function Dashboard({ data }: { data: SiteData }) {
  const latest = data.scored[data.scored.length - 1];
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

  const week = view.week ?? latest;
  const picked = view.keywords ?? keywordsOf(data, view.category).slice(0, 4);
  const updated = new Date(data.updated);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <header className="pt-10 pb-6">
        <p className="text-xs uppercase tracking-[0.2em] text-muted">Hacker News, week by week</p>
        <h1 className="head mt-2 text-5xl font-semibold sm:text-6xl">TechPulse</h1>
        <p className="head mt-3 max-w-2xl text-xl text-muted">
          Which languages, tools and AI names Hacker News is talking about, and which are suddenly talked about more or less than usual.
        </p>
        <p className="num mt-4 text-sm text-muted">
          {data.storyCount.toLocaleString("en-US")} stories since {day(data.since)} · updated daily · last update{" "}
          {day(data.updated)}, {updated.toISOString().slice(11, 16)} UTC ·{" "}
          <a href={REPO_URL}>Code on GitHub</a>
        </p>
      </header>

      <div className="sticky top-0 z-10 -mx-4 border-y border-ink bg-paper/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <fieldset className="flex flex-wrap gap-2" aria-label="Category">
            {["All", ...data.categories].map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={view.category === c}
                onClick={() => update({ category: c, keywords: null })}
                className={`border border-ink px-3 py-1 text-sm ${view.category === c ? "bg-ink text-paper" : "hover:bg-rule"}`}
              >
                {c}
              </button>
            ))}
          </fieldset>
          <nav className="ml-auto flex gap-4 text-sm" aria-label="Sections">
            <a href="#this-week">This week</a>
            <a href="#trends">Trends</a>
            <a href="#keywords">All keywords</a>
            <a href="#how">How the numbers work</a>
          </nav>
        </div>
      </div>

      <main>
        <ThisWeek data={data} week={week} latest={latest} category={view.category} onWeek={(w) => update({ week: w === latest ? null : w })} />
        <Trends
          data={data}
          category={view.category}
          keywords={picked}
          period={view.period}
          onKeywords={(keywords) => update({ keywords })}
          onPeriod={(period: PeriodId) => update({ period })}
        />
        <KeywordsTable data={data} week={week} category={view.category} />
        <HowItWorks />
      </main>
    </div>
  );
}
