import type { Mover } from "@/lib/derive";
import { plural } from "@/lib/format";

const ROW = 30;
const LABEL = 120;
const WIDTH = 640;

export function MoversChart({ movers }: { movers: Mover[] }) {
  const top = movers.reduce((a, m) => (Math.abs(m.change) > Math.abs(a.change) ? m : a));
  const rose = top.change > 0;
  const hasUp = movers.some((m) => m.change > 0);
  const hasDown = movers.some((m) => m.change < 0);
  const plot = WIDTH - LABEL;
  const zero = LABEL + plot * (hasUp && hasDown ? 0.5 : hasDown ? 0.85 : 0.15);
  const scale = (plot * 0.3) / Math.abs(top.change);
  const height = movers.length * ROW + 8;
  return (
    <figure className="mt-4">
      <p className="mb-2">
        <strong>{top.keyword} {rose ? "rose" : "fell"} most:</strong> {plural(top.stories, "story", "stories")}, {rose ? "up" : "down"} from {top.previous}.
      </p>
      <svg viewBox={`0 0 ${WIDTH} ${height}`} width="100%" role="img"
        aria-label={`Bar chart of the change in stories vs last week for ${movers.map((m) => m.keyword).join(", ")}.`}>
        <line x1={zero} x2={zero} y1={0} y2={height} stroke="#1c1a17" />
        {movers.map((m, i) => {
          const w = Math.abs(m.change) * scale;
          const y = i * ROW + 4;
          const up = m.change > 0;
          return (
            <g key={m.keyword}>
              <text x={LABEL - 10} y={y + 17} textAnchor="end" fontSize="13" fill="#1c1a17">{m.keyword}</text>
              <rect x={up ? zero : zero - w} y={y + 3} width={w} height={ROW - 10} fill={up ? "#1f7a5c" : "#b3261e"} />
              <text x={up ? zero + w + 6 : zero - w - 6} y={y + 17} textAnchor={up ? "start" : "end"} fontSize="12" fill="#5f5b52">{m.label}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
