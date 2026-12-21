const LINKS = [
  { label: "radisahrachmadi@gmail.com", href: "mailto:radisahrachmadi@gmail.com" },
  { label: "GitHub", href: "https://github.com/radisahussein" },
  { label: "LinkedIn", href: "https://www.linkedin.com/in/radisarachmadi" },
];

// The year is fixed text, not computed, so a rebuild never changes the page by itself.
export function Footer() {
  return (
    <footer className="mt-16 border-t border-rule pt-6 text-sm text-muted">
      <p>© 2026 Radisa Rachmadi</p>
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
        {LINKS.map((l, i) => (
          <span key={l.href}>
            {i > 0 && <span aria-hidden="true" className="mr-3">·</span>}
            <a href={l.href} className="underline underline-offset-2 hover:text-ink">{l.label}</a>
          </span>
        ))}
      </p>
    </footer>
  );
}
