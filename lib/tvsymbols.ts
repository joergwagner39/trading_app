// Zuordnung TradingView-Symbol ↔ Yahoo-Symbol für die Live-Widgets.

export type TvSymbol = { tv: string; yahoo: string; title: string };

export const TV_MARKETS: Record<string, TvSymbol[]> = {
  Indizes: [
    { tv: "XETR:DAX", yahoo: "^GDAXI", title: "DAX" },
    { tv: "INDEX:SX5E", yahoo: "^STOXX50E", title: "Euro Stoxx 50" },
    { tv: "SIX:SMI", yahoo: "^SSMI", title: "SMI" },
    { tv: "FOREXCOM:SPXUSD", yahoo: "^GSPC", title: "S&P 500" },
    { tv: "FOREXCOM:NSXUSD", yahoo: "^NDX", title: "Nasdaq 100" },
    { tv: "FOREXCOM:DJI", yahoo: "^DJI", title: "Dow Jones" },
    { tv: "FOREXCOM:UKXGBP", yahoo: "^FTSE", title: "FTSE 100" },
    { tv: "INDEX:NKY", yahoo: "^N225", title: "Nikkei 225" },
    { tv: "INDEX:HSI", yahoo: "^HSI", title: "Hang Seng" },
    { tv: "CAPITALCOM:VIX", yahoo: "^VIX", title: "VIX" },
  ],
  Rohstoffe: [
    { tv: "TVC:GOLD", yahoo: "GC=F", title: "Gold" },
    { tv: "TVC:SILVER", yahoo: "SI=F", title: "Silber" },
    { tv: "TVC:UKOIL", yahoo: "BZ=F", title: "Brent" },
    { tv: "TVC:USOIL", yahoo: "CL=F", title: "WTI" },
  ],
  Devisen: [
    { tv: "FX:EURUSD", yahoo: "EURUSD=X", title: "EUR/USD" },
    { tv: "FX:EURCHF", yahoo: "EURCHF=X", title: "EUR/CHF" },
    { tv: "FX:USDJPY", yahoo: "USDJPY=X", title: "USD/JPY" },
    { tv: "FX:GBPUSD", yahoo: "GBPUSD=X", title: "GBP/USD" },
  ],
  Krypto: [
    { tv: "BITSTAMP:BTCUSD", yahoo: "BTC-USD", title: "Bitcoin" },
    { tv: "BITSTAMP:ETHUSD", yahoo: "ETH-USD", title: "Ethereum" },
    { tv: "COINBASE:SOLUSD", yahoo: "SOL-USD", title: "Solana" },
  ],
};

export const TV_TICKER: TvSymbol[] = [
  ...TV_MARKETS.Indizes,
  ...TV_MARKETS.Rohstoffe,
  ...TV_MARKETS.Devisen.slice(0, 2),
  ...TV_MARKETS.Krypto.slice(0, 2),
];

// TradingView-Börse → Yahoo-Suffix
const SUFFIX: Record<string, string> = {
  XETR: "DE", FWB: "F", EURONEXT: "PA", LSE: "L", SIX: "SW", MIL: "MI", BME: "MC",
  OMXCOP: "CO", OMXSTO: "ST", OMXHEX: "HE", OSL: "OL", VIE: "VI", TSX: "TO", HKEX: "HK", TSE: "T",
};
const US = new Set(["NASDAQ", "NYSE", "AMEX", "NYSEARCA", "BATS", "OTC", "CBOE"]);
const CRYPTO = new Set(["BINANCE", "COINBASE", "BITSTAMP", "KRAKEN", "BITFINEX", "BYBIT", "OKX", "CRYPTO", "GEMINI"]);
const FX = new Set(["FX", "FX_IDC", "OANDA", "FOREXCOM", "SAXO", "PEPPERSTONE", "CAPITALCOM"]);

/** Wandelt ein TradingView-Symbol (z. B. XETR:SAP, NASDAQ:NVDA) in ein Yahoo-Symbol um. */
export function fromTradingViewSymbol(tv: string): string {
  const known = Object.values(TV_MARKETS).flat().find((s) => s.tv === tv);
  if (known) return known.yahoo;
  const [ex, raw] = tv.includes(":") ? tv.split(":") : ["", tv];
  if (!ex || US.has(ex)) return raw.replace(/\./g, "-");
  if (CRYPTO.has(ex)) {
    const m = raw.match(/^([A-Z0-9]+?)(USDT|USDC|USD|EUR)$/);
    return m ? `${m[1]}-${m[2].startsWith("USD") ? "USD" : m[2]}` : raw;
  }
  if (FX.has(ex) && /^[A-Z]{6}$/.test(raw)) return `${raw}=X`;
  const suf = SUFFIX[ex];
  return suf ? `${raw.replace(/_/g, "-")}.${suf}` : raw;
}

// Yahoo-Suffix → TradingView-Börse (für den Export)
const EXCH: Record<string, string> = Object.fromEntries(Object.entries(SUFFIX).map(([k, v]) => [v, k]));
EXCH.PA = "EURONEXT";
EXCH.AS = "EURONEXT";
EXCH.BR = "EURONEXT";
EXCH.LS = "EURONEXT";

/** Yahoo-Symbol → TradingView-Symbol (SAP.DE → XETR:SAP, BRK-B → BRK.B, BTC-USD → BITSTAMP:BTCUSD). */
export function toTvSymbol(yahoo: string): string {
  const known = Object.values(TV_MARKETS).flat().find((s) => s.yahoo === yahoo);
  if (known) return known.tv;
  if (/^[A-Z0-9]+-(USD|EUR)$/.test(yahoo)) return `BITSTAMP:${yahoo.replace("-", "")}`;
  if (/^[A-Z]{6}=X$/.test(yahoo)) return `FX:${yahoo.slice(0, 6)}`;
  const dot = yahoo.lastIndexOf(".");
  if (dot > 0 && EXCH[yahoo.slice(dot + 1)]) return `${EXCH[yahoo.slice(dot + 1)]}:${yahoo.slice(0, dot).replace(/-/g, "_")}`;
  return yahoo.replace(/-/g, ".");
}

/** Liest eine aus TradingView exportierte Liste („NASDAQ:NVDA,XETR:SAP,###Abschnitt,…“). */
export function parseTradingViewList(text: string): { symbols: string[]; sections: string[] } {
  const symbols: string[] = [];
  const sections: string[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const t = raw.trim();
    if (!t) continue;
    if (t.startsWith("###")) {
      sections.push(t.replace(/^#+/, ""));
      continue;
    }
    const y = fromTradingViewSymbol(t.toUpperCase());
    if (y && !symbols.includes(y)) symbols.push(y);
  }
  return { symbols, sections };
}

/** Watchlist als Text, den TradingView über „Liste importieren“ einlesen kann. */
export const toTradingViewList = (yahoo: string[]) => yahoo.map(toTvSymbol).join(",");
