import "server-only";
import { computeMetrics } from "./analysis";
import { getHistory, mapLimit } from "./data";
import { EU_SECTOR_ETFS, SECTOR_ETFS } from "./universe";

export const PERIODS = [
  { id: "d1", label: "1 Tag", days: 1 },
  { id: "w1", label: "1 Woche", days: 5 },
  { id: "m1", label: "1 Monat", days: 21 },
  { id: "m3", label: "3 Monate", days: 63 },
  { id: "ytd", label: "Lfd. Jahr", days: 0 },
  { id: "y1", label: "1 Jahr", days: 252 },
] as const;
export type PeriodId = (typeof PERIODS)[number]["id"];

export type SectorRow = {
  symbol: string;
  name: string;
  region: "USA" | "Europa";
  last: number;
  currency: string;
  date: string;
  perf: Record<PeriodId, number | null>;
  trendScore: number;
  rsi14: number | null;
  distSma200Pct: number | null;
  spark: number[];
};

export async function getSectors(): Promise<{ rows: SectorRow[]; at: string }> {
  const list = [
    ...Object.entries(SECTOR_ETFS).map(([symbol, name]) => ({ symbol, name, region: "USA" as const })),
    ...Object.entries(EU_SECTOR_ETFS).map(([symbol, name]) => ({ symbol, name: name.replace(/^Europa /, ""), region: "Europa" as const })),
  ];
  const rows = await mapLimit(list, 8, async (s): Promise<SectorRow | null> => {
    try {
      const h = await getHistory(s.symbol, 10 * 60_000);
      const c = h.candles;
      if (c.length < 30) return null;
      const last = c[c.length - 1];
      const back = (n: number) => (c.length > n ? (last.close / c[c.length - 1 - n].close - 1) * 100 : null);
      const yearStart = c.findLast((x) => x.time < last.time.slice(0, 4) + "-01-01");
      const m = computeMetrics(c);
      return {
        ...s,
        last: last.close,
        currency: h.currency,
        date: last.time,
        perf: {
          d1: back(1),
          w1: back(5),
          m1: back(21),
          m3: back(63),
          ytd: yearStart ? (last.close / yearStart.close - 1) * 100 : null,
          y1: back(252),
        },
        trendScore: m.trendScore,
        rsi14: m.rsi14,
        distSma200Pct: m.distSma200Pct,
        spark: c.slice(-63).map((x) => x.close),
      };
    } catch {
      return null;
    }
  });
  return { rows: rows.filter((r): r is SectorRow => r != null), at: new Date().toISOString() };
}
