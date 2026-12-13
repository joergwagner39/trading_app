"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useJson } from "@/lib/useJson";
import type { PeriodId, SectorRow } from "@/lib/sectors";
import { fmtNum, fmtPct } from "@/lib/format";
import Sparkline from "@/components/Sparkline";

const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "d1", label: "1T" },
  { id: "w1", label: "1W" },
  { id: "m1", label: "1M" },
  { id: "m3", label: "3M" },
  { id: "ytd", label: "YTD" },
  { id: "y1", label: "1J" },
];
// Skala für die Farbe der Kacheln je Zeitraum (ab hier volle Farbe)
const SCALE: Record<PeriodId, number> = { d1: 2.5, w1: 5, m1: 8, m3: 15, ytd: 25, y1: 30 };
type Region = "USA" | "Europa";

const tone = (v: number | null | undefined) => (v == null ? "" : v > 0 ? "pos" : v < 0 ? "neg" : "");
const href = (s: string) => `/stock/${encodeURIComponent(s)}`;

export default function SectorsPage() {
  const { data, error, loading } = useJson<{ rows: SectorRow[]; at: string }>("/api/sectors", 5 * 60_000);
  const [region, setRegion] = useState<Region>("USA");
  const [period, setPeriod] = useState<PeriodId>("w1");
  const [sort, setSort] = useState<{ col: PeriodId | "trend"; dir: 1 | -1 }>({ col: "w1", dir: -1 });

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem("sectors.v1") ?? "{}");
      if (s.region) setRegion(s.region);
      if (s.period) (setPeriod(s.period), setSort({ col: s.period, dir: -1 }));
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("sectors.v1", JSON.stringify({ region, period }));
    } catch {}
  }, [region, period]);

  const rows = (data?.rows ?? []).filter((r) => r.region === region);
  const byPeriod = [...rows].sort((a, b) => (b.perf[period] ?? -Infinity) - (a.perf[period] ?? -Infinity));
  const table = [...rows].sort((a, b) => {
    const get = (r: SectorRow) => (sort.col === "trend" ? r.trendScore : r.perf[sort.col]) ?? -Infinity;
    return (get(a) - get(b)) * sort.dir;
  });
  const max = Math.max(...byPeriod.map((r) => Math.abs(r.perf[period] ?? 0)), 0.5);
  const pick = (p: PeriodId) => (setPeriod(p), setSort({ col: p, dir: -1 }));
  const head = (col: PeriodId | "trend", label: string, cls = "") => (
    <th className={cls} aria-sort={sort.col === col ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button onClick={() => setSort((s) => ({ col, dir: s.col === col ? ((-s.dir) as 1 | -1) : -1 }))}>
        {label}
        {sort.col === col && <span aria-hidden>{sort.dir === 1 ? " ↑" : " ↓"}</span>}
      </button>
    </th>
  );
  const bg = (v: number | null) => {
    const x = Math.max(-1, Math.min(1, (v ?? 0) / SCALE[period]));
    const a = 0.18 + Math.abs(x) * 0.72;
    return x >= 0 ? `rgb(34 197 94 / ${a})` : `rgb(240 82 82 / ${a})`;
  };
  const best = byPeriod[0];
  const worst = byPeriod[byPeriod.length - 1];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Sektoren</h1>
          <p className="muted">
            Wie sich die Sektoren zuletzt bewegt haben – {region === "USA" ? "SPDR-Sektor-ETFs (XLK, XLV, XLRE, XLP …) plus Halbleiter und Rüstung" : "iShares STOXX Europe 600 Sektor-ETFs (Xetra)"}.
          </p>
        </div>
      </div>

      <div className="filters">
        <div className="seg" role="tablist" aria-label="Region">
          {(["USA", "Europa"] as Region[]).map((r) => (
            <button key={r} className={region === r ? "on" : ""} onClick={() => setRegion(r)}>{r}</button>
          ))}
        </div>
        <div className="seg" role="tablist" aria-label="Zeitraum">
          {PERIODS.map((p) => (
            <button key={p.id} className={period === p.id ? "on" : ""} onClick={() => pick(p.id)}>{p.label}</button>
          ))}
        </div>
        {data && <span className="muted small">Stand {new Date(data.at).toLocaleString("de-DE")}</span>}
      </div>

      {error && <p className="error">Fehler: {error}</p>}
      {loading && !data && <p className="muted loading">Lade Sektor-ETFs… (beim ersten Mal bis zu 20 Sek.)</p>}

      {data && rows.length > 0 && (
        <>
          <div className="grid2 sector-top">
            <section className="card">
              <h2>Heatmap · {PERIODS.find((p) => p.id === period)!.label}</h2>
              <div className="heatmap big">
                {byPeriod.map((r) => (
                  <Link key={r.symbol} href={href(r.symbol)} style={{ background: bg(r.perf[period]) }} title={`${r.name} (${r.symbol})`}>
                    <span>
                      <b className="sym">{r.symbol.replace(".DE", "")}</b> {r.name}
                    </span>
                    <b>{fmtPct(r.perf[period], 1)}</b>
                  </Link>
                ))}
              </div>
            </section>
            <section className="card">
              <h2>Rangliste · {PERIODS.find((p) => p.id === period)!.label}</h2>
              <ul className="sbars">
                {byPeriod.map((r) => {
                  const v = r.perf[period] ?? 0;
                  return (
                    <li key={r.symbol}>
                      <Link href={href(r.symbol)} title={r.symbol}>
                        <b className="sym">{r.symbol.replace(".DE", "")}</b> {r.name}
                      </Link>
                      <span className="sbar">
                        <span className="zero" />
                        <i className={v >= 0 ? "up" : "down"} style={{ width: `${(Math.abs(v) / max) * 50}%`, [v >= 0 ? "left" : "right"]: "50%" }} />
                      </span>
                      <span className={`num ${tone(r.perf[period])}`}>{fmtPct(r.perf[period], 1)}</span>
                    </li>
                  );
                })}
              </ul>
              {best && worst && (
                <p className="muted small" style={{ marginTop: 10 }}>
                  Stärkster Sektor: <b className="pos">{best.name}</b> ({fmtPct(best.perf[period], 1)}) · schwächster: <b className="neg">{worst.name}</b> ({fmtPct(worst.perf[period], 1)})
                </p>
              )}
            </section>
          </div>

          <section className="card">
            <h2>Alle Zeiträume</h2>
            <div className="table-wrap flat">
              <table className="scan">
                <thead>
                  <tr>
                    <th className="name">Sektor</th>
                    <th className="hide-sm">Kurs</th>
                    {head("d1", "1T")}
                    {head("w1", "1W")}
                    {head("m1", "1M", "hide-sm")}
                    {head("m3", "3M")}
                    {head("ytd", "YTD", "hide-sm")}
                    {head("y1", "1J", "hide-sm")}
                    {head("trend", "Trend", "hide-sm")}
                    <th className="hide-sm">3 Monate</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((r) => (
                    <tr key={r.symbol}>
                      <td className="name">
                        <Link href={href(r.symbol)}>
                          <b>{r.symbol.replace(".DE", "")}</b>
                          <span>{r.name}</span>
                        </Link>
                      </td>
                      <td className="hide-sm">{fmtNum(r.last)}</td>
                      {(["d1", "w1", "m1", "m3", "ytd", "y1"] as PeriodId[]).map((p) => (
                        <td key={p} className={`${tone(r.perf[p])} ${["m1", "ytd", "y1"].includes(p) ? "hide-sm" : ""}`}>{fmtPct(r.perf[p], 1)}</td>
                      ))}
                      <td className="hide-sm">
                        <span className="meter" title={`Trendstärke ${r.trendScore} / 100`}>
                          <span className="bar"><i style={{ width: `${r.trendScore}%` }} /></span>
                          <b>{r.trendScore}</b>
                        </span>
                      </td>
                      <td className="hide-sm">
                        <Sparkline values={r.spark} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted small" style={{ marginTop: 8 }}>
              Klick auf einen Sektor öffnet den ETF mit Chartanalyse. Die Aktien eines US-Sektors siehst du im Screener unter „Sektor-ETFs USA“ → „Aktien →“.
            </p>
          </section>
        </>
      )}
    </>
  );
}
