"use client";

import type { TrendSeries } from "@/lib/derive";
import { slotColour } from "@/lib/slots";
import { TrendChart } from "./TrendChart";

export function TrendPreview({ weeks, series }: { weeks: string[]; series: TrendSeries[] }) {
  return <TrendChart weeks={weeks} series={series} colours={series.map((_, i) => slotColour(i))} />;
}
