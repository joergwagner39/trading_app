import "server-only";
import YahooFinance from "yahoo-finance2";
import { DEMO, getHistory, normalizeSymbol } from "./data";
import { scoreFundamentals, type FundData, type FundScore, type YearFin } from "./valuation";
import { sectorOf } from "./universe";

const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const num = (v: unknown): number | null => {
  if (typeof v === "number" && isFinite(v)) return v;
  if (v && typeof v === "object" && "raw" in (v as Any)) return num((v as Any).raw);
  return null;
};
const pctOf = (v: unknown) => {
  const n = num(v);
  return n == null ? null : n * 100;
};

const cache = new Map<string, { at: number; v: { data: FundData; score: FundScore } }>();

/** Umrechnungskurs Bilanzwährung → Kurswährung (inkl. britischer Pence). */
async function fxRate(from: string, to: string): Promise<number> {
  const pence = to === "GBp";
  const base = pence ? "GBP" : to;
  const mult = pence ? 100 : 1;
  if (!from || from === base) return mult;
  if (from === "GBp") return (await fxRate("GBP", to)) / 100;
  try {
    const q = (await yf.quote(`${from}${base}=X`, {}, { validateResult: false })) as Any;
    const r = num(q?.regularMarketPrice);
    return r ? r * mult : mult;
  } catch {
    return mult;
  }
}

async function fetchYahoo(symbol: string): Promise<FundData> {
  const qs = (await yf.quoteSummary(
    symbol,
    { modules: ["price", "summaryDetail", "financialData", "defaultKeyStatistics", "earningsTrend", "assetProfile"] },
    { validateResult: false },
  )) as Any;
  const price = qs.price ?? {};
  const sd = qs.summaryDetail ?? {};
  const fd = qs.financialData ?? {};
  const ks = qs.defaultKeyStatistics ?? {};
  const ap = qs.assetProfile ?? {};
  const trend: Any[] = qs.earningsTrend?.trend ?? [];
  const g5 = trend.find((t) => t.period === "+5y")?.growth;
  const g1 = trend.find((t) => t.period === "+1y")?.earningsEstimate?.growth ?? trend.find((t) => t.period === "+1y")?.growth;

  let ts: Any[] = [];
  try {
    const p1 = new Date();
    p1.setFullYear(p1.getFullYear() - 6);
    ts = (await yf.fundamentalsTimeSeries(symbol, { period1: p1, type: "annual", module: "all" }, { validateResult: false })) as Any[];
  } catch {
    ts = [];
  }
  const byYear = new Map<number, YearFin>();
  for (const r of ts ?? []) {
    const year = new Date(r.date).getUTCFullYear();
    if (!isFinite(year)) continue;
    const y = byYear.get(year) ?? { year, revenue: null, netIncome: null, ebitda: null, operatingIncome: null, fcf: null, ocf: null, capex: null, equity: null, debt: null, cash: null, shares: null };
    const set = (k: keyof YearFin, ...keys: string[]) => {
      for (const kk of keys) {
        const v = num(r[kk]);
        if (v != null) {
          (y[k] as number | null) = v;
          return;
        }
      }
    };
    set("revenue", "totalRevenue", "operatingRevenue");
    set("netIncome", "netIncome", "netIncomeCommonStockholders");
    set("ebitda", "EBITDA", "normalizedEBITDA");
    set("operatingIncome", "operatingIncome");
    set("fcf", "freeCashFlow");
    set("ocf", "operatingCashFlow");
    set("capex", "capitalExpenditure");
    set("equity", "stockholdersEquity", "commonStockEquity");
    set("debt", "totalDebt");
    set("cash", "cashCashEquivalentsAndShortTermInvestments", "cashAndCashEquivalents");
    set("shares", "ordinarySharesNumber", "dilutedAverageShares", "shareIssued");
    byYear.set(year, y);
  }
  const history = [...byYear.values()].filter((y) => y.revenue != null || y.fcf != null).sort((a, b) => a.year - b.year).slice(-5);

  const currency = String(price.currency ?? sd.currency ?? "");
  const finCurrency = String(fd.financialCurrency ?? currency);
  const fx = await fxRate(finCurrency, currency);
  const p = num(price.regularMarketPrice) ?? num(fd.currentPrice) ?? 0;
  const shares = num(ks.sharesOutstanding) ?? num(price.sharesOutstanding) ?? history.at(-1)?.shares ?? null;
  const sector = String(ap.sector ?? sectorOf(symbol));
  const industry = String(ap.industry ?? "");
  const isFinancial = /Bank|Insurance|Capital Markets|Asset Management|Mortgage/i.test(industry) || /Banken|Versicherungen/.test(sectorOf(symbol));
  const fcfTtm = num(fd.freeCashflow);

  return {
    symbol,
    name: String(price.longName ?? price.shortName ?? symbol),
    currency,
    finCurrency,
    fx,
    price: p,
    marketCap: shares ? p * shares : num(price.marketCap),
    shares,
    sector,
    industry,
    isFinancial,
    trailingPE: num(sd.trailingPE),
    forwardPE: num(sd.forwardPE) ?? num(ks.forwardPE),
    peg: num(ks.pegRatio) ?? num(ks.trailingPegRatio),
    priceToBook: num(ks.priceToBook),
    priceToSales: num(sd.priceToSalesTrailing12Months),
    evToEbitda: num(ks.enterpriseToEbitda),
    dividendYield: pctOf(sd.dividendYield),
    payoutRatio: pctOf(sd.payoutRatio),
    beta: num(sd.beta) ?? num(ks.beta),
    revenueGrowth: pctOf(fd.revenueGrowth),
    earningsGrowth: pctOf(fd.earningsGrowth),
    growth5y: pctOf(g5) ?? pctOf(g1),
    grossMargin: pctOf(fd.grossMargins),
    operatingMargin: pctOf(fd.operatingMargins),
    profitMargin: pctOf(fd.profitMargins),
    roe: pctOf(fd.returnOnEquity),
    debtToEquity: num(fd.debtToEquity),
    currentRatio: num(fd.currentRatio),
    totalCash: num(fd.totalCash),
    totalDebt: num(fd.totalDebt),
    ebitda: num(fd.ebitda),
    freeCashflow: fcfTtm ?? history.at(-1)?.fcf ?? null,
    revenue: num(fd.totalRevenue) ?? history.at(-1)?.revenue ?? null,
    targetMean: num(fd.targetMeanPrice),
    analystCount: num(fd.numberOfAnalystOpinions),
    recommendation: fd.recommendationKey ? String(fd.recommendationKey) : null,
    history,
  };
}

// --- Demo-Daten -------------------------------------------------------------------
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
async function demoData(symbol: string): Promise<FundData> {
  let h = 0;
  for (const ch of symbol) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const r = rng(h);
  const hist = await getHistory(symbol);
  const price = hist.candles.at(-1)!.close;
  const shares = Math.round((50 + r() * 2000) * 1e6);
  const quality = r(); // 0 = schwach, 1 = stark
  const margin = 0.04 + quality * 0.25;
  let revenue = price * shares * (0.15 + r() * 0.6);
  const growth = -0.03 + quality * 0.18;
  const history: YearFin[] = [];
  const year = new Date().getFullYear() - 5;
  revenue /= Math.pow(1 + growth, 5);
  for (let k = 0; k < 5; k++) {
    revenue *= 1 + growth + (r() - 0.5) * 0.06;
    const ni = revenue * margin * (0.8 + r() * 0.4);
    const fcf = ni * (0.6 + r() * 0.7) - (quality < 0.25 ? revenue * 0.08 : 0);
    history.push({ year: year + k, revenue, netIncome: ni, ebitda: ni * 1.6, operatingIncome: ni * 1.3, fcf, ocf: fcf * 1.3, capex: -fcf * 0.3, equity: revenue * 0.6, debt: revenue * (0.1 + (1 - quality) * 0.6), cash: revenue * 0.15, shares });
  }
  const last = history.at(-1)!;
  const eps = last.netIncome! / shares;
  const isFinancial = /Banken|Versicherungen/.test(sectorOf(symbol));
  return {
    symbol, name: hist.name, currency: hist.currency, finCurrency: hist.currency, fx: 1, price, marketCap: price * shares, shares,
    sector: sectorOf(symbol), industry: "", isFinancial,
    trailingPE: price / eps, forwardPE: (price / eps) * (1 - growth), peg: price / eps / Math.max(growth * 100, 1),
    priceToBook: (price * shares) / last.equity!, priceToSales: (price * shares) / last.revenue!, evToEbitda: (price * shares + last.debt! - last.cash!) / last.ebitda!,
    dividendYield: r() * 4, payoutRatio: 20 + r() * 70, beta: 0.7 + r() * 0.9,
    revenueGrowth: growth * 100 + (r() - 0.5) * 6, earningsGrowth: growth * 120 + (r() - 0.5) * 10, growth5y: growth * 100,
    grossMargin: 25 + quality * 45, operatingMargin: margin * 130, profitMargin: margin * 100, roe: (last.netIncome! / last.equity!) * 100,
    debtToEquity: (last.debt! / last.equity!) * 100, currentRatio: 0.8 + quality * 1.6,
    totalCash: last.cash, totalDebt: last.debt, ebitda: last.ebitda, freeCashflow: last.fcf, revenue: last.revenue,
    targetMean: price * (0.9 + r() * 0.35), analystCount: Math.round(5 + r() * 30), recommendation: "buy",
    history, demo: true,
  };
}

/** Fundamentaldaten + Ampel für ein Symbol (12 h Cache). */
export async function getFundamentals(symbol: string): Promise<{ data: FundData; score: FundScore }> {
  symbol = normalizeSymbol(symbol);
  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < 12 * 3600_000) return hit.v;
  const data = DEMO ? await demoData(symbol) : await fetchYahoo(symbol);
  // aktuellen Kurs aus dem Kurs-Cache nehmen, damit Ampel und Chart zusammenpassen
  try {
    const h = await getHistory(symbol);
    const last = h.candles.at(-1)?.close;
    if (last && data.currency === h.currency) {
      data.price = last;
      if (data.shares) data.marketCap = last * data.shares;
    }
  } catch {}
  const v = { data, score: scoreFundamentals(data) };
  cache.set(symbol, { at: Date.now(), v });
  return v;
}
