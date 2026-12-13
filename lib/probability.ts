// Aktuelle Muster einer Aktie + Wahrscheinlichkeit für steigende/fallende Kurse
// in 10 bzw. 20 Handelstagen (aus der Musterstatistik in pattern-stats.json).

import type { Candle } from "./indicators.ts";
import { HORIZONS, RECENT_DAYS, SIGNALS, combine, detectSignals, recent, shrunk, type Bias, type HorizonStats, type Level, type SignalKey } from "./signals.ts";
import statsJson from "./pattern-stats.json" with { type: "json" };

export type PatternStats = {
  generatedAt: string;
  universe: number;
  observations: number;
  from: string;
  to: string;
  horizons: Record<string, HorizonStats>;
  validation: Record<string, unknown>;
};

export const STATS = statsJson as unknown as PatternStats;

export type ActiveSignal = {
  key: SignalKey;
  label: string;
  group: string;
  bias: Bias;
  desc: string;
  date: string;
  daysAgo: number;
  /** historische Quote „Kurs höher“ nach 10/20 Tagen, Anzahl Fälle, Ø-Rendite */
  up10: number | null;
  up20: number | null;
  n20: number;
  avg20: number | null;
  /** Einfluss auf die Wahrscheinlichkeit in Prozentpunkten (geschrumpft) */
  edge20: number;
};

export type Probability = {
  p10: number; // Wahrscheinlichkeit „höher in 10 Handelstagen“
  p20: number;
  base10: number;
  base20: number;
  signals: ActiveSignal[];
  levels: Level[];
};

export function probability(candles: Candle[], stats: PatternStats = STATS): Probability | null {
  if (candles.length < 260) return null;
  const { events, levels } = detectSignals(candles);
  const last = candles.length - 1;
  const active = recent(events, last);
  const h10 = stats.horizons["10"];
  const h20 = stats.horizons["20"];

  // pro Signal der jüngste Tag, an dem es auftrat
  const seen = new Map<SignalKey, number>();
  for (let d = last; d > last - RECENT_DAYS && d >= 0; d--) for (const k of events[d]) if (active.has(k) && !seen.has(k)) seen.set(k, last - d);

  const signals: ActiveSignal[] = [...seen].map(([key, daysAgo]) => {
    const s10 = h10.signals[key];
    const s20 = h20.signals[key];
    return {
      key,
      ...SIGNALS[key],
      date: candles[last - daysAgo].time,
      daysAgo,
      up10: s10?.up ?? null,
      up20: s20?.up ?? null,
      n20: s20?.n ?? 0,
      avg20: s20?.avg ?? null,
      edge20: s20 ? (shrunk(s20, h20.base) - h20.base) * 100 : 0,
    };
  });
  signals.sort((a, b) => Math.abs(b.edge20) - Math.abs(a.edge20));

  return {
    p10: combine(active, h10),
    p20: combine(active, h20),
    base10: h10.base,
    base20: h20.base,
    signals,
    levels,
  };
}

export { HORIZONS };
