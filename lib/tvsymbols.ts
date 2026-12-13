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
const US = new Set(["NASDAQ", "NYSE", "AMEX", "NYSEARCA", "BATS", "OTC"]);

/** Wandelt ein TradingView-Symbol (z. B. XETR:SAP, NASDAQ:NVDA) in ein Yahoo-Symbol um. */
export function fromTradingViewSymbol(tv: string): string {
  const known = Object.values(TV_MARKETS).flat().find((s) => s.tv === tv);
  if (known) return known.yahoo;
  const [ex, raw] = tv.includes(":") ? tv.split(":") : ["", tv];
  if (!ex || US.has(ex)) return raw.replace(/\./g, "-");
  const suf = SUFFIX[ex];
  return suf ? `${raw.replace(/_/g, "-")}.${suf}` : raw;
}
