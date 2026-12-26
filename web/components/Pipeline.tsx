const STEPS = [
  { name: "GitHub Actions", note: "starts a run every day at 06:00 UTC" },
  { name: "Hacker News search API", note: "new stories, fetched in 6-hour windows" },
  { name: "Python", note: "finds keywords in titles, scores every week" },
  { name: "DuckDB", note: "one file holds stories and derived tables" },
  { name: "Release file", note: "hn.duckdb, public, kept between runs" },
  { name: "Vercel build", note: "reads the file and bakes static pages" },
];

export function Pipeline() {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="From Hacker News to this site">
      {STEPS.map((s, i) => (
        <li key={s.name} className="relative border border-ink p-4">
          <span className="num text-xs text-muted">{i + 1}</span>
          <p className="head text-lg font-semibold leading-snug">{s.name}</p>
          <p className="mt-1 text-sm text-muted">{s.note}</p>
          {i < STEPS.length - 1 && (
            <span aria-hidden="true" className="absolute -bottom-3 left-1/2 z-[1] -translate-x-1/2 bg-paper px-1 text-muted sm:hidden">↓</span>
          )}
        </li>
      ))}
    </ol>
  );
}
