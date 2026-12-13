"use client";
import Link from "next/link";
import { useJson } from "@/lib/useJson";
import type { Quote } from "@/lib/quotes";
import { fmtNum, fmtPct } from "@/lib/format";

export const fmtLast = (v: number) => fmtNum(v, v < 10 ? 4 : v > 1000 ? 2 : 2);

/** Laufende Kurszeile unter der Kopfzeile (wie im Terminal). */
export default function Ticker() {
  const { data } = useJson<{ quotes: Quote[] }>("/api/quotes", 60_000);
  const q = data?.quotes ?? [];
  if (!q.length) return <div className="ticker" aria-hidden />;
  const items = q.map((x) => (
    <Link key={x.symbol} href={`/stock/${encodeURIComponent(x.symbol)}`} className="tick">
      <b>{x.name}</b> {fmtLast(x.last)}{" "}
      <span className={x.chgPct == null ? "" : x.chgPct >= 0 ? "pos" : "neg"}>
        {x.chgPct == null ? "" : x.chgPct >= 0 ? "▲" : "▼"} {fmtPct(x.chgPct, 2)}
      </span>
    </Link>
  ));
  return (
    <div className="ticker" aria-label="Marktübersicht">
      <div className="ticker-track">
        <div>{items}</div>
        <div aria-hidden>{items}</div>
      </div>
    </div>
  );
}
