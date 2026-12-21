"use client";

import { useState } from "react";
import { slotColour, SLOTS } from "@/lib/slots";

export function KeywordPicker({ keywords, options, slots, onChange }: {
  keywords: string[]; options: string[]; slots: Record<string, number>; onChange: (k: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const full = keywords.length >= SLOTS;
  const matches = query ? options.filter((k) => k.toLowerCase().includes(query.toLowerCase()) && !keywords.includes(k)).slice(0, 8) : [];
  return (
    <div className="flex flex-wrap items-center gap-2">
      {keywords.map((k) => (
        <button key={k} type="button" onClick={() => onChange(keywords.filter((x) => x !== k))} aria-label={`Remove ${k}`}
          className="flex items-center gap-2 border-2 bg-paper px-2.5 py-1 text-sm" style={{ borderColor: slotColour(slots[k]) }}>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: slotColour(slots[k]) }} />
          {k} <span aria-hidden="true">×</span>
        </button>
      ))}
      <div className="relative">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} disabled={full} aria-label="Add a keyword"
          placeholder={full ? `Up to ${SLOTS} keywords` : "Add a keyword"} className="border border-ink bg-paper px-2 py-1 text-sm disabled:opacity-50" />
        {matches.length > 0 && (
          <ul className="absolute z-20 mt-1 w-56 border border-ink bg-paper shadow">
            {matches.map((k) => (
              <li key={k}>
                <button type="button" className="block w-full px-3 py-1.5 text-left text-sm hover:bg-rule"
                  onClick={() => { onChange([...keywords, k]); setQuery(""); }}>{k}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
