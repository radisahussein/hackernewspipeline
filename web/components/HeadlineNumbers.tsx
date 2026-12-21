import type { WeekNumbers } from "@/lib/headlines";

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border-t-[1.5px] border-ink pt-2">
      <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
      <dd className="head num text-3xl font-semibold">{value}</dd>
      {note && <dd className="num text-sm text-muted">{note}</dd>}
    </div>
  );
}

export function HeadlineNumbers({ n, category }: { n: WeekNumbers; category: string }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
      <Figure label="Stories" value={n.stories.toLocaleString("en-US")} note="all stories that week" />
      <Figure label="Named a keyword" value={n.named.toLocaleString("en-US")} note={`${n.share.toFixed(1)}%${category === "All" ? "" : ` in ${category}`}`} />
      <Figure label="Keywords mentioned" value={`${n.mentioned} of ${n.keywords}`} />
      <Figure label="Unusual" value={String(n.unusual)} note={`of ${n.keywords} keywords`} />
    </dl>
  );
}
