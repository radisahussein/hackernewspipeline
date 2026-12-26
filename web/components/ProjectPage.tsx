import { keywordsOf, trend } from "@/lib/derive";
import { day } from "@/lib/format";
import type { StackGroup } from "@/lib/stack";
import type { SiteData } from "@/lib/types";
import { Footer } from "./Footer";
import { Pipeline } from "./Pipeline";
import { Section } from "./Section";
import { TrendPreview } from "./TrendPreview";

const REPO_URL = "https://github.com/radisahussein/hackernewspipeline";
const DB_URL = `${REPO_URL}/releases/download/v1.0.0/hn.duckdb`;

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="border-t-[1.5px] border-ink pt-2">
      <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
      <dd className="head num text-3xl font-semibold">{value}</dd>
      <dd className="num text-sm text-muted">{note}</dd>
    </div>
  );
}

function OpenDashboard({ className = "" }: { className?: string }) {
  return (
    <a href="/dashboard" style={{ color: "var(--paper)" }} className={`inline-block border border-ink bg-ink px-5 py-2 no-underline hover:bg-accent ${className}`}>
      Open the dashboard
    </a>
  );
}

export function ProjectPage({ data, stack }: { data: SiteData; stack: StackGroup[] }) {
  const picked = keywordsOf(data, "All").slice(0, 4);
  const { weeks, series } = trend(data, picked, "6m");
  const latest = data.scored[data.scored.length - 1];
  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <header className="pt-10 pb-6">
        <p className="text-xs uppercase tracking-[0.2em] text-muted">A project on Hacker News, week by week</p>
        <h1 className="head mt-2 text-5xl font-semibold sm:text-6xl">TechPulse</h1>
        <p className="head mt-3 max-w-3xl text-xl text-muted">
          TechPulse shows which languages, tools and AI names Hacker News is talking about, and which of them are suddenly talked about more
          or less than usual. A pipeline fetches every new story each day, finds the technologies named in its title, scores each one per
          week and flags the unusual weeks. The result is a static website with no server behind it.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <OpenDashboard />
          <a href={REPO_URL}>Code on GitHub</a>
        </div>
      </header>

      <main>
        <Section id="numbers" kicker="Key numbers" title="What the data holds">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
            <Figure label="Stories stored" value={data.storyCount.toLocaleString("en-US")} note={`since ${day(data.since)}`} />
            <Figure label="Keywords tracked" value={String(Object.keys(data.keywords).length)} note={`in ${data.categories.length} categories`} />
            <Figure label="Weeks scored" value={String(data.scored.length)} note={`newest: week of ${day(latest)}`} />
            <Figure label="Last update" value={day(data.updated)} note={`${data.updated.slice(11, 16)} UTC, daily`} />
          </dl>
        </Section>

        <Section id="preview" kicker="Preview" title="The most mentioned keywords, last six months"
          summary="Stories per week naming each keyword. The dashboard adds categories, a week view with the unusual keywords, and every keyword's top stories."
          aside={<OpenDashboard />}>
          <TrendPreview weeks={weeks} series={series} />
        </Section>

        <Section id="built" kicker="How it&apos;s built" title="From Hacker News to this page"
          summary="Only the stories carry over between runs. Every other table is rebuilt from them, so a change to the keyword list or the scoring reaches all stored stories on the next run.">
          <Pipeline />
        </Section>

        <Section id="stack" kicker="Stack" title="What it is made with">
          <div className="grid gap-8 md:grid-cols-2">
            {stack.map((g) => (
              <div key={g.title}>
                <h3 className="text-xs uppercase tracking-[0.18em] text-muted">{g.title}</h3>
                <ul className="mt-2 divide-y divide-rule border-y border-rule">
                  {g.items.map((i) => (
                    <li key={i.name} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
                      <span><strong>{i.name}</strong> <span className="num text-muted">{i.version}</span></span>
                      <span className="text-sm text-muted">{i.role}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>

        <Section id="method" kicker="Method" title="How the numbers are made">
          <ul className="max-w-3xl list-disc space-y-3 pl-5">
            <li>A story counts for a keyword when its title names it. Titles only, never links.</li>
            <li>The hype score ranks each keyword against all others in the week by stories, points and comments.</li>
            <li>A week is unusual when a keyword&apos;s share of stories is more than 2 standard deviations from its previous 12 weeks.</li>
          </ul>
          <p className="mt-4">
            <a href="/dashboard#how">Read the full method</a> · <a href={REPO_URL}>Source code</a> · <a href={DB_URL}>Download the database</a>
          </p>
        </Section>
      </main>
      <Footer />
    </div>
  );
}
