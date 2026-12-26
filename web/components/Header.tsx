import { day } from "@/lib/format";
import type { SiteData } from "@/lib/types";

const REPO_URL = "https://github.com/radisahussein/hackernewspipeline";

export const SECTIONS = [
  ["#this-week", "This week"],
  ["#trends", "Trends"],
  ["#keywords", "All keywords"],
  ["#how", "How the numbers work"],
] as const;

export function SectionLinks({ className }: { className: string }) {
  return (
    <nav className={className} aria-label="Sections">
      {SECTIONS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
    </nav>
  );
}

export function Header({ data }: { data: SiteData }) {
  return (
    <header className="pt-10 pb-6">
      <p className="text-xs uppercase tracking-[0.2em] text-muted">Hacker News, week by week · <a href="/" className="text-muted">About this project</a></p>
      <h1 className="head mt-2 text-5xl font-semibold sm:text-6xl">TechPulse</h1>
      <p className="head mt-3 max-w-2xl text-xl text-muted">
        Which languages, tools and AI names Hacker News is talking about, and which are suddenly talked about more or less than usual.
      </p>
      <p className="num mt-4 text-sm text-muted">
        {data.storyCount.toLocaleString("en-US")} stories since {day(data.since)} · updated daily · last update{" "}
        {day(data.updated)}, {data.updated.slice(11, 16)} UTC · <a href={REPO_URL}>Code on GitHub</a>
      </p>
      <SectionLinks className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm md:hidden" />
    </header>
  );
}

export function CategoryBar({ categories, value, onChange }: { categories: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="sticky top-0 z-10 -mx-4 border-y border-ink bg-paper px-4 py-3 sm:-mx-6 sm:px-6">
      <div className="flex items-center gap-x-6">
        <fieldset className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:pb-0" aria-label="Category">
          {["All", ...categories].map((c) => (
            <button key={c} type="button" aria-pressed={value === c} onClick={() => onChange(c)}
              className={`shrink-0 border border-ink px-3 py-1 text-sm ${value === c ? "bg-ink text-paper" : "hover:bg-rule"}`}>
              {c}
            </button>
          ))}
        </fieldset>
        <SectionLinks className="ml-auto hidden gap-4 text-sm md:flex" />
      </div>
    </div>
  );
}
