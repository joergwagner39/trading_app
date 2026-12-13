import "server-only";
import { getHistory, mapLimit } from "./data";

// Kurszeile und Marktmonitor im Terminal-Stil.
export const QUOTE_LIST = [
  { symbol: "^GDAXI", name: "DAX", group: "Indizes" },
  { symbol: "^STOXX50E", name: "EURO STOXX 50", group: "Indizes" },
  { symbol: "^SSMI", name: "SMI", group: "Indizes" },
  { symbol: "^FTSE", name: "FTSE 100", group: "Indizes" },
  { symbol: "^GSPC", name: "S&P 500", group: "Indizes" },
  { symbol: "^IXIC", name: "NASDAQ", group: "Indizes" },
  { symbol: "^DJI", name: "DOW JONES", group: "Indizes" },
  { symbol: "^RUT", name: "RUSSELL 2000", group: "Indizes" },
  { symbol: "^N225", name: "NIKKEI 225", group: "Indizes" },
  { symbol: "^HSI", name: "HANG SENG", group: "Indizes" },
  { symbol: "^VIX", name: "VIX", group: "Indizes" },
  { symbol: "^TNX", name: "US 10J RENDITE", group: "Zinsen & Rohstoffe" },
  { symbol: "GC=F", name: "GOLD", group: "Zinsen & Rohstoffe" },
  { symbol: "SI=F", name: "SILBER", group: "Zinsen & Rohstoffe" },
  { symbol: "BZ=F", name: "BRENT", group: "Zinsen & Rohstoffe" },
  { symbol: "HG=F", name: "KUPFER", group: "Zinsen & Rohstoffe" },
  { symbol: "EURUSD=X", name: "EUR/USD", group: "Devisen & Krypto" },
  { symbol: "EURCHF=X", name: "EUR/CHF", group: "Devisen & Krypto" },
  { symbol: "USDJPY=X", name: "USD/JPY", group: "Devisen & Krypto" },
  { symbol: "BTC-USD", name: "BITCOIN", group: "Devisen & Krypto" },
  { symbol: "ETH-USD", name: "ETHEREUM", group: "Devisen & Krypto" },
] as const;

export type Quote = { symbol: string; name: string; group: string; last: number; chg: number | null; chgPct: number | null; spark: number[]; date: string };

export async function getQuotes(): Promise<{ quotes: Quote[]; at: string }> {
  const rows = await mapLimit([...QUOTE_LIST], 8, async (q): Promise<Quote | null> => {
    try {
      const h = await getHistory(q.symbol, 2 * 60_000);
      const c = h.candles;
      if (c.length < 2) return null;
      const last = c[c.length - 1].close;
      const prev = c[c.length - 2].close;
      return {
        ...q,
        last,
        chg: last - prev,
        chgPct: prev ? (last / prev - 1) * 100 : null,
        spark: c.slice(-60).map((x) => x.close),
        date: c[c.length - 1].time,
      };
    } catch {
      return null;
    }
  });
  return { quotes: rows.filter((r): r is Quote => r != null), at: new Date().toISOString() };
}
