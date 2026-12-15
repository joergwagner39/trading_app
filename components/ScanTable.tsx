"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { ScanRow } from "@/lib/scan";
import { fmtNum, fmtPct, fmtPrice } from "@/lib/format";
import SignalBadge from "./SignalBadge";
import WatchButton from "./WatchButton";
import { useWatchlist } from "@/lib/watchlist";
import { LightDot, LIGHT_LABEL } from "./FundamentalCard";
import type { Light } from "@/lib/valuation";
import { STATS } from "@/lib/probability";
import type { Smz } from "@/lib/smz";

export type ColId = "fund" | "weight" | "sector" | "price" | "change" | "signal" | "trend" | "rsi" | "dist200" | "dist200w" | "adx" | "perf3m" | "perf6m" | "perf12m" | "high52" | "p20" | "p10" | "smz" | "smzDist" | "smzHigh";

type Col = { id: ColId; label: string; get: (r: ScanRow) => number | null; render: (r: ScanRow) => React.ReactNode; hideSm?: boolean };

const tone = (v: number | null | undefined) => (v == null ? "" : v > 0 ? "pos" : v < 0 ? "neg" : "");

type FundMap = Record<string, { light: Light; score: number | null; fair: number | null } | null>;
const LIGHT_ORDER: Record<Light, number> = { grün: 3, gelb: 2, rot: 1, "keine Daten": 0 };

const COLS: Record<ColId, Col> = {
  fund: { id: "fund", label: "Fundamental", get: () => null, render: () => null },
  weight: { id: "weight", label: "Anteil im ETF", get: (r) => r.weight ?? null, render: (r) => (r.weight != null ? fmtNum(r.weight, 1) + " %" : "–") },
  sector: { id: "sector", label: "Sektor", get: () => null, render: (r) => <span className="sector">{r.sector}</span>, hideSm: true },
  price: { id: "price", label: "Kurs", get: (r) => r.metrics.price, render: (r) => fmtPrice(r.metrics.price, r.currency) },
  change: { id: "change", label: "Tag", get: (r) => r.metrics.changePct, render: (r) => <span className={tone(r.metrics.changePct)}>{fmtPct(r.metrics.changePct)}</span> },
  signal: { id: "signal", label: "Signal", get: (r) => r.score, render: (r) => <SignalBadge signal={r.signal} score={r.score} /> },
  trend: {
    id: "trend", label: "Trendstärke", get: (r) => r.metrics.trendScore,
    render: (r) => (
      <span className="meter" title={`${r.metrics.trendScore} / 100`}>
        <span className="bar"><i style={{ width: `${r.metrics.trendScore}%` }} /></span>
        <b>{r.metrics.trendScore}</b>
      </span>
    ),
  },
  rsi: {
    id: "rsi", label: "RSI 14", get: (r) => r.metrics.rsi14,
    render: (r) => <span className={r.metrics.rsi14 != null && r.metrics.rsi14 < 30 ? "pos strong" : r.metrics.rsi14 != null && r.metrics.rsi14 > 70 ? "neg strong" : ""}>{fmtNum(r.metrics.rsi14, 0)}</span>,
  },
  dist200: { id: "dist200", label: "Abst. SMA 200", get: (r) => r.metrics.distSma200Pct, render: (r) => <span className={tone(r.metrics.distSma200Pct)}>{fmtPct(r.metrics.distSma200Pct)}</span> },
  dist200w: { id: "dist200w", label: "Abst. 200-W-Linie", get: (r) => r.metrics.distSma200wPct, render: (r) => <span className={tone(r.metrics.distSma200wPct)}>{fmtPct(r.metrics.distSma200wPct)}</span> },
  adx: { id: "adx", label: "ADX", get: (r) => r.metrics.adx14, render: (r) => fmtNum(r.metrics.adx14, 0), hideSm: true },
  perf3m: { id: "perf3m", label: "3 M", get: (r) => r.metrics.perf3m, render: (r) => <span className={tone(r.metrics.perf3m)}>{fmtPct(r.metrics.perf3m, 0)}</span>, hideSm: true },
  perf6m: { id: "perf6m", label: "6 M", get: (r) => r.metrics.perf6m, render: (r) => <span className={tone(r.metrics.perf6m)}>{fmtPct(r.metrics.perf6m, 0)}</span>, hideSm: true },
  perf12m: { id: "perf12m", label: "12 M", get: (r) => r.metrics.perf12m, render: (r) => <span className={tone(r.metrics.perf12m)}>{fmtPct(r.metrics.perf12m, 0)}</span>, hideSm: true },
  p20: { id: "p20", label: "Chance ↑ 20T", get: (r) => r.p20 ?? null, render: (r) => <ProbCell p={r.p20} base={STATS.horizons["20"].base} /> },
  p10: { id: "p10", label: "Chance ↑ 10T", get: (r) => r.p10 ?? null, render: (r) => <ProbCell p={r.p10} base={STATS.horizons["10"].base} />, hideSm: true },
  smz: { id: "smz", label: "Smart Money Zone", get: (r) => (r.smz ? ZONE_ORDER[r.smz.zone] : null), render: (r) => <SmzCell z={r.smz} cur={r.currency} /> },
  smzDist: { id: "smzDist", label: "bis Zone", get: (r) => (r.smz && r.smz.zone !== "gescheitert" ? r.smz.distPct : null), render: (r) => (r.smz && r.smz.zone !== "gescheitert" ? (r.smz.distPct > 0 ? fmtPct(-r.smz.distPct, 1) : <b className="pos">in Zone</b>) : <span className="muted">–</span>) },
  smzHigh: { id: "smzHigh", label: "Swing High → Low", get: (r) => (r.smz ? (r.smz.low / r.smz.high - 1) * 100 : null), render: (r) => (r.smz ? <span className="smz-swing" title={`Swing High ${r.smz.highDate} · Swing Low ${r.smz.lowDate}`}>{fmtNum(r.smz.high)} → {fmtNum(r.smz.low)}</span> : "–"), hideSm: true },
  high52: { id: "high52", label: "vom 52W-Hoch", get: (r) => r.metrics.distHigh52wPct, render: (r) => fmtPct(r.metrics.distHigh52wPct), hideSm: true },
};

export default function ScanTable({
  rows,
  cols,
  initialSort,
  empty = "Keine Treffer.",
  removable = false,
  rowAction,
  fund,
}: {
  rows: ScanRow[];
  cols: ColId[];
  initialSort: { col: ColId | "name"; dir: 1 | -1 };
  empty?: string;
  removable?: boolean;
  rowAction?: (r: ScanRow) => React.ReactNode;
  fund?: FundMap;
}) {
  // Fundamental-Spalte braucht die nachgeladenen Ampeln
  const colDef = (c: ColId): Col =>
    c !== "fund"
      ? COLS[c]
      : {
          ...COLS.fund,
          get: (r) => {
            const f = fund?.[r.symbol];
            return f ? LIGHT_ORDER[f.light] * 1000 + (f.score ?? 0) : null;
          },
          render: (r) => {
            const f = fund?.[r.symbol];
            if (fund == null || !(r.symbol in fund)) return <span className="muted">…</span>;
            if (!f) return <span className="muted">–</span>;
            return (
              <span className="fundcell" title={`${LIGHT_LABEL[f.light]}${f.score != null ? ` · Score ${f.score}` : ""}`}>
                <LightDot light={f.light} /> {f.score ?? "–"}
              </span>
            );
          },
        };
  const [sort, setSort] = useState(initialSort);
  const sorted = useMemo(() => {
    const s = [...rows];
    if (sort.col === "name") s.sort((a, b) => a.name.localeCompare(b.name) * sort.dir);
    else if (sort.col === "sector") s.sort((a, b) => (a.sector.localeCompare(b.sector) || a.name.localeCompare(b.name)) * sort.dir);
    else {
      const get = colDef(sort.col).get;
      s.sort((a, b) => ((get(a) ?? -Infinity) - (get(b) ?? -Infinity)) * sort.dir);
    }
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort, fund]);

  const head = (id: ColId | "name", label: string, cls = "") => (
    <th className={cls} aria-sort={sort.col === id ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button onClick={() => setSort((s) => ({ col: id, dir: s.col === id ? ((-s.dir) as 1 | -1) : id === "name" ? 1 : -1 }))}>
        {label}
        {sort.col === id && <span aria-hidden>{sort.dir === 1 ? " ↑" : " ↓"}</span>}
      </button>
    </th>
  );

  if (!rows.length) return <p className="muted empty">{empty}</p>;

  return (
    <div className="table-wrap">
      <table className="scan">
        <thead>
          <tr>
            {head("name", "Aktie", "name")}
            {cols.map((c) => head(c, colDef(c).label, colDef(c).hideSm ? "hide-sm" : ""))}
            {rowAction && <th className="act" aria-label="Aktionen" />}
            <th className="act" aria-label="Watchlist" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.symbol}>
              <td className="name">
                <Link href={`/stock/${encodeURIComponent(r.symbol)}`}>
                  <b>{r.symbol}</b>
                  <span>{r.name}</span>
                </Link>
              </td>
              {cols.map((c) => (
                <td key={c} className={`num ${colDef(c).hideSm ? "hide-sm" : ""}`}>{colDef(c).render(r)}</td>
              ))}
              {rowAction && <td className="act">{rowAction(r)}</td>}
              <td className="act">{removable ? <RemoveButton symbol={r.symbol} /> : <WatchButton symbol={r.symbol} compact />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RemoveButton({ symbol }: { symbol: string }) {
  const wl = useWatchlist();
  return (
    <button className="remove" title="Von Watchlist entfernen" aria-label={`${symbol} von Watchlist entfernen`} onClick={() => wl.remove(symbol)}>
      ✕
    </button>
  );
}

/** Wahrscheinlichkeit „Kurs höher“; Farbe nach Abstand zur Basisrate aller Aktien. */
function ProbCell({ p, base }: { p: number | null | undefined; base: number }) {
  if (p == null) return <span className="muted">–</span>;
  const d = (p - base) * 100;
  return (
    <span className={d >= 1.5 ? "pos strong" : d <= -1.5 ? "neg strong" : ""} title={`Basisrate aller Aktien: ${Math.round(base * 100)} %`}>
      {Math.round(p * 100)} %
    </span>
  );
}

const ZONE_ORDER: Record<Smz["zone"], number> = { smz: 3, ibz: 2, darüber: 1, gescheitert: 0 };

/** Lage zur Smart Money Zone: Zonenname plus Preisbereich. */
function SmzCell({ z, cur }: { z: Smz | null; cur: string }) {
  if (!z) return <span className="muted">–</span>;
  const range =
    z.zone === "smz" ? `${fmtNum(z.smzBot)} – ${fmtNum(z.mid)}` : `${fmtNum(z.mid)} – ${fmtNum(z.ibzTop)}`;
  const title = `Institutional Buy Zone ${fmtNum(z.mid)} – ${fmtNum(z.ibzTop)} ${cur} · Smart Money Zone ${fmtNum(z.smzBot)} – ${fmtNum(z.mid)} ${cur} · Stop unter ${fmtNum(z.smzBot)}`;
  if (z.zone === "gescheitert") return <span className="smz-tag dead" title={title}>gescheitert</span>;
  return (
    <span className={`smz-tag ${z.zone}`} title={title}>
      <b>{z.zone === "smz" ? "Smart Money" : z.zone === "ibz" ? "Institutional" : "IBZ"}</b> {range}
    </span>
  );
}
