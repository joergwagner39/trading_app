import { test } from "node:test";
import assert from "node:assert/strict";
import { clusters, combine, detectSignals, recent, type HorizonStats } from "./signals.ts";
import { probability } from "./probability.ts";
import type { Candle } from "./indicators.ts";

/** Tageskerzen entlang eines Streckenzugs mit leichtem Rauschen. */
function path(points: number[], bars = 20): Candle[] {
  const out: Candle[] = [];
  let prev = points[0];
  const d = new Date("2020-01-01T00:00:00Z");
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.6;
  for (let k = 1; k < points.length; k++) {
    for (let j = 1; j <= bars; j++) {
      const close = points[k - 1] + ((points[k] - points[k - 1]) * j) / bars + rnd();
      do d.setUTCDate(d.getUTCDate() + 1);
      while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
      out.push({ time: d.toISOString().slice(0, 10), open: prev, high: Math.max(prev, close) + 0.4, low: Math.min(prev, close) - 0.4, close, volume: 1000 });
      prev = close;
    }
  }
  return out;
}

test("clusters fasst nahe Preise zusammen", () => {
  assert.deepEqual(clusters([100, 100.5, 120, 101]).map(([, n]) => n), [3, 1]);
});

test("Doppelboden-Ausbruch wird erkannt – ohne Blick in die Zukunft", () => {
  const c = path([130, 110, 100, 115, 100.5, 125], 25);
  const { events } = detectSignals(c);
  const hit = events.findIndex((e) => e.has("double_bottom"));
  assert.ok(hit > 0, "Doppelboden erkannt");
  // gleiche Erkennung, wenn die Daten genau an diesem Tag enden
  const cut = detectSignals(c.slice(0, hit + 1));
  assert.ok(cut.events[hit].has("double_bottom"));
});

test("Abwärtstrend und 52-Wochen-Tief bei fallender Aktie", () => {
  const c = path([200, 190, 180, 170, 160, 150, 140, 130, 120, 110, 100, 90, 80, 70, 60], 25);
  const { events, levels } = detectSignals(c);
  const last = events.length - 1;
  assert.ok(events[last].has("trend_down"));
  assert.ok(events.some((e) => e.has("low_52w")));
  assert.ok(levels.every((l) => l.kind === "resistance" || l.price < c[last].close));
});

test("combine: ohne Muster Basisrate, bullische Muster erhöhen, gedämpft", () => {
  const st: HorizonStats = { base: 0.55, signals: { rsi_oversold: { n: 4000, up: 0.65, avg: 0.02 }, low_52w: { n: 4000, up: 0.65, avg: 0.02 }, evening_star: { n: 2000, up: 0.5, avg: -0.01 } } };
  assert.equal(combine([], st), 0.55);
  const one = combine(["rsi_oversold"], st);
  const two = combine(["rsi_oversold", "low_52w"], st);
  assert.ok(one > 0.6 && one < 0.65);
  assert.ok(two > one && two < 0.7, "zwei Muster stärker, aber gedämpft");
  assert.ok(combine(["evening_star"], st) < 0.55);
});

test("recent: Ereignisse der letzten 5 Tage, Trend nur heute", () => {
  const ev = [new Set(["hammer", "trend_up"]), new Set(), new Set(), new Set(), new Set(), new Set(["trend_down"])] as never;
  assert.deepEqual([...recent(ev, 5)].sort(), ["trend_down"]);
  assert.deepEqual([...recent(ev, 4)].sort(), ["hammer"]);
});

test("probability liefert Werte zwischen 0 und 1 mit Unterstützungen", () => {
  const c = path([100, 140, 120, 160, 130, 170, 150, 180, 160, 190, 175, 200, 185], 25);
  const p = probability(c)!;
  assert.ok(p.p10 > 0 && p.p10 < 1 && p.p20 > 0 && p.p20 < 1);
  assert.ok(p.levels.some((l) => l.kind === "support"));
  assert.equal(probability(c.slice(0, 100)), null);
});
