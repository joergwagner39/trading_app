// Erzeugt lib/pattern-stats.json: Trefferquote je technischem Muster.
//
// Für alle Aktien des Screeners (Deutschland, USA, Europa) werden 10 Jahre
// Tageskurse von Yahoo geladen. An jedem Tag wird mit lib/signals.ts geprüft,
// welche Muster auftreten, und gezählt, wie oft der Kurs 10 bzw. 20
// Handelstage später höher lag.
//
// Zusätzlich eine Kontrolle: Statistik nur aus den ersten 70 % der Zeit,
// geprüft an den letzten 30 % (Daten, die beim Zählen nicht verwendet wurden).
//
//   npm run stats            (alle Aktien)
//   npm run stats -- 10      (nur die ersten 10, zum Testen)

import { writeFileSync } from "node:fs";
import YahooFinance from "yahoo-finance2";
import type { Candle } from "../lib/indicators.ts";
import { HORIZONS, SIGNAL_KEYS, combine, detectSignals, recent, type HorizonStats, type SignalKey, type SignalStat } from "../lib/signals.ts";
import { UNIVERSES } from "../lib/universe.ts";

const OUT = new URL("../lib/pattern-stats.json", import.meta.url);
const YEARS = 10;
const TRAIN_SHARE = 0.7;

const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

type Row = { time: string; ev: Set<SignalKey>; active: Set<SignalKey>; fwd: Partial<Record<number, number>> };

async function load(symbol: string): Promise<Candle[]> {
  const period1 = new Date();
  period1.setFullYear(period1.getFullYear() - YEARS);
  const res = await yf.chart(symbol, { period1, interval: "1d" });
  const byDay = new Map<string, Candle>();
  for (const q of res.quotes) {
    if (q.open == null || q.high == null || q.low == null || q.close == null || q.high <= 0) continue;
    const time = new Date(q.date).toISOString().slice(0, 10);
    byDay.set(time, { time, open: q.open, high: q.high, low: q.low, close: q.close, volume: q.volume ?? 0 });
  }
  return [...byDay.values()];
}

function stats(rows: Row[], hz: number): HorizonStats {
  let ups = 0;
  let cnt = 0;
  const per = new Map<SignalKey, number[]>(SIGNAL_KEYS.map((k) => [k, []]));
  for (const r of rows) {
    const ret = r.fwd[hz];
    if (ret == null) continue;
    cnt++;
    if (ret > 0) ups++;
    for (const k of r.ev) per.get(k)!.push(ret);
  }
  const signals: Partial<Record<SignalKey, SignalStat>> = {};
  for (const [k, rets] of per) {
    const n = rets.length;
    signals[k] = {
      n,
      up: n ? round(rets.filter((x) => x > 0).length / n) : null,
      avg: n ? round(rets.reduce((s, x) => s + x, 0) / n) : null,
    };
  }
  return { base: round(cnt ? ups / cnt : 0.5), signals };
}

const round = (x: number) => Math.round(x * 10000) / 10000;

async function main() {
  const limit = Number(process.argv[2]) || Infinity;
  const symbols = UNIVERSES.all.symbols.slice(0, limit);
  const byStock: Row[][] = [];
  const errors: string[] = [];
  const started = Date.now();

  let next = 0;
  async function worker() {
    while (next < symbols.length) {
      const sym = symbols[next++];
      try {
        const candles = await load(sym);
        if (candles.length < 300) throw new Error("zu wenig Kurshistorie");
        const { events } = detectSignals(candles);
        const C = candles.map((c) => c.close);
        byStock.push(
          candles.map((c, t) => ({
            time: c.time,
            ev: events[t],
            active: recent(events, t),
            fwd: Object.fromEntries(HORIZONS.filter((hz) => t + hz < C.length).map((hz) => [hz, C[t + hz] / C[t] - 1])),
          })),
        );
        process.stderr.write(`  ${sym}: ${candles.length} Tage\n`);
      } catch (e) {
        errors.push(sym);
        process.stderr.write(`  ${sym}: FEHLER ${(e as Error).message}\n`);
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));

  const rows = byStock.flat();
  const times = [...new Set(rows.map((r) => r.time))].sort();
  const cut = times[Math.floor(times.length * TRAIN_SHARE)];

  const horizons: Record<string, HorizonStats> = {};
  const validation: Record<string, unknown> = { split: cut };
  for (const hz of HORIZONS) {
    horizons[hz] = stats(rows, hz);
    const train = stats(rows.filter((r) => r.time < cut), hz);
    const bins = [[0, 0.45], [0.45, 0.5], [0.5, 0.55], [0.55, 0.6], [0.6, 0.65], [0.65, 1.01]];
    const agg = bins.map(() => ({ n: 0, up: 0, p: 0 }));
    for (const r of rows) {
      const ret = r.fwd[hz];
      if (r.time < cut || ret == null) continue;
      const p = combine(r.active, train);
      const bi = bins.findIndex(([lo, hi]) => p >= lo && p < hi);
      agg[bi].n++;
      agg[bi].up += ret > 0 ? 1 : 0;
      agg[bi].p += p;
    }
    const testN = agg.reduce((s, a) => s + a.n, 0);
    validation[hz] = {
      trainBase: train.base,
      testBase: round(agg.reduce((s, a) => s + a.up, 0) / Math.max(1, testN)),
      bins: bins.map(([lo, hi], i) => ({
        from: lo,
        to: Math.min(hi, 1),
        n: agg[i].n,
        pred: agg[i].n ? round(agg[i].p / agg[i].n) : null,
        actual: agg[i].n ? round(agg[i].up / agg[i].n) : null,
      })),
    };
  }

  const out = {
    generatedAt: new Date().toISOString().slice(0, 19) + "Z",
    universe: byStock.length,
    observations: rows.filter((r) => r.fwd[HORIZONS[HORIZONS.length - 1]] != null).length,
    from: times[0],
    to: times[times.length - 1],
    horizons,
    validation,
    errors,
  };
  writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
  process.stderr.write(`Fertig in ${Math.round((Date.now() - started) / 1000)} s: ${byStock.length} Aktien, ${out.observations} Beobachtungen\n`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
