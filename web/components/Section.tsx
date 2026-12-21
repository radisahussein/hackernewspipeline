export function Section({ id, kicker, title, summary, aside, children }: {
  id: string; kicker?: string; title: string; summary?: string; aside?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 pt-14">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-rule pb-4">
        <div className="max-w-3xl">
          {kicker && <p className="text-xs uppercase tracking-[0.18em] text-muted">{kicker}</p>}
          <h2 className="head mt-1 text-2xl font-semibold leading-tight sm:text-3xl">{title}</h2>
          {summary && <p className="mt-2 text-muted">{summary}</p>}
        </div>
        {aside}
      </div>
      <div className="pt-6">{children}</div>
    </section>
  );
}
