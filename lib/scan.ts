import "server-only";
import { analyze, type Metrics, type Signal } from "./analysis";
import { getHistory, mapLimit } from "./data";
import { sectorOf } from "./universe";
import type { Smz } from "./smz";

export type ScanRow = {
  symbol: string;
  name: string;
  currency: string;
  sector: string;
  weight?: number | null; // Gewichtung im ETF (nur bei ETF-Positionen)
  signal: Signal;
  score: number;
  metrics: Metrics;
  p10: number | null; // Wahrscheinlichkeit „höher in 10 Handelstagen“
  p20: number | null;
  smz: Smz | null; // Smart Money Zone (DiCarlo)
};

export type ScanResult = { rows: ScanRow[]; failed: string[]; demo: boolean; at: string; etf?: { symbol: string; name: string; source: string } | null };

export async function scan(symbols: string[], maxAgeMs = 15 * 60_000): Promise<ScanResult> {
  const failed: string[] = [];
  let demo = false;
  const rows = await mapLimit(symbols, 8, async (symbol): Promise<ScanRow | null> => {
    try {
      const h = await getHistory(symbol, maxAgeMs);
      demo ||= h.demo;
      if (h.candles.length < 60) throw new Error("zu wenig Historie");
      const a = analyze(h.candles);
      return { symbol: h.symbol, name: h.name, currency: h.currency, sector: sectorOf(h.symbol), signal: a.signal, score: a.score, metrics: a.metrics, p10: a.prob?.p10 ?? null, p20: a.prob?.p20 ?? null, smz: a.smz };
    } catch {
      failed.push(symbol);
      return null;
    }
  });
  return { rows: rows.filter((r): r is ScanRow => r != null), failed, demo, at: new Date().toISOString() };
}
