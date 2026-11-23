// Fundamentale Bewertung (Ampel) und DCF-Modell. Reine Funktionen – laufen auf
// dem Server (Ampel) und im Browser (DCF mit Schiebereglern).

export type YearFin = {
  year: number;
  revenue: number | null;
  netIncome: number | null;
  ebitda: number | null;
  operatingIncome: number | null;
  fcf: number | null;
  ocf: number | null;
  capex: number | null;
  equity: number | null;
  debt: number | null;
  cash: number | null;
  shares: number | null;
};

export type FundData = {
  symbol: string;
  name: string;
  currency: string; // Kurswährung
  finCurrency: string; // Währung der Bilanz
  fx: number; // 1 Einheit finCurrency = fx Einheiten Kurswährung
  price: number;
  marketCap: number | null; // in Kurswährung
  shares: number | null;
  sector: string;
  industry: string;
  isFinancial: boolean;
  trailingPE: number | null;
  forwardPE: number | null;
  peg: number | null;
  priceToBook: number | null;
  priceToSales: number | null;
  evToEbitda: number | null;
  dividendYield: number | null; // %
  payoutRatio: number | null; // %
  beta: number | null;
  revenueGrowth: number | null; // % ggü. Vorjahr
  earningsGrowth: number | null; // %
  growth5y: number | null; // erwartetes Gewinnwachstum p. a. (Analysten), %
  grossMargin: number | null; // %
  operatingMargin: number | null;
  profitMargin: number | null;
  roe: number | null;
  debtToEquity: number | null; // in % (Yahoo-Konvention)
  currentRatio: number | null;
  totalCash: number | null; // finCurrency
  totalDebt: number | null;
  ebitda: number | null;
  freeCashflow: number | null; // TTM, finCurrency
  revenue: number | null; // TTM
  targetMean: number | null; // Analysten-Kursziel (Kurswährung)
  analystCount: number | null;
  recommendation: string | null;
  history: YearFin[]; // jährlich, älteste zuerst
  demo?: boolean;
};

export type Rating = "gut" | "mittel" | "schlecht";
export type Category = "Bewertung" | "Wachstum" | "Profitabilität" | "Finanzkraft" | "Cashflow" | "Dividende";
export type Metric = { category: Category; label: string; value: string; rating: Rating | null; note: string };
export type Light = "grün" | "gelb" | "rot" | "keine Daten";
export type FundScore = {
  light: Light;
  score: number | null; // 0–100
  categories: { name: Category; score: number | null; weight: number }[];
  metrics: Metric[];
  strengths: string[];
  weaknesses: string[];
  dcfDefaults: DcfInputs | null;
  dcfNote: string | null;
  dcfFair: number | null; // fairer Wert je Aktie mit Standardannahmen
};

export const CATEGORY_WEIGHTS: Record<Category, number> = {
  Bewertung: 25, Wachstum: 20, Profitabilität: 20, Finanzkraft: 20, Cashflow: 15, Dividende: 0,
};

const pct = (v: number | null | undefined, d = 1) => (v == null || !isFinite(v) ? "–" : `${v.toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d })} %`);
const x = (v: number | null | undefined, d = 1) => (v == null || !isFinite(v) ? "–" : v.toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d }));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** höher ist besser: ≥ good → gut, ≥ ok → mittel, sonst schlecht */
const hi = (v: number | null, good: number, ok: number): Rating | null => (v == null || !isFinite(v) ? null : v >= good ? "gut" : v >= ok ? "mittel" : "schlecht");
/** niedriger ist besser */
const lo = (v: number | null, good: number, ok: number): Rating | null => (v == null || !isFinite(v) ? null : v <= good ? "gut" : v <= ok ? "mittel" : "schlecht");

function cagr(first: number | null | undefined, last: number | null | undefined, years: number) {
  if (first == null || last == null || first <= 0 || last <= 0 || years <= 0) return null;
  return (Math.pow(last / first, 1 / years) - 1) * 100;
}

// --- DCF ------------------------------------------------------------------------
export type DcfInputs = {
  baseFcf: number; // letzter Free Cashflow, Kurswährung
  growth: number; // % p. a. Jahre 1–5
  terminalGrowth: number; // % ewiges Wachstum
  wacc: number; // % Kapitalkosten
  netDebt: number; // Kurswährung (negativ = Nettocash)
  shares: number;
  years: number; // Prognosejahre (10)
};
export type DcfRow = { year: number; growth: number; fcf: number; discount: number; pv: number };
export type DcfResult = { rows: DcfRow[]; pvSum: number; terminal: number; pvTerminal: number; ev: number; equity: number; perShare: number; terminalShare: number };

export function dcf(i: DcfInputs): DcfResult | null {
  if (!(i.baseFcf > 0) || !(i.shares > 0) || i.wacc <= i.terminalGrowth) return null;
  const rows: DcfRow[] = [];
  let fcf = i.baseFcf;
  let pvSum = 0;
  const fadeStart = Math.min(5, i.years);
  for (let t = 1; t <= i.years; t++) {
    // Jahre 1–5: Wachstum laut Annahme, danach linear auf das ewige Wachstum abschmelzen
    const g = t <= fadeStart ? i.growth : i.growth + ((i.terminalGrowth - i.growth) * (t - fadeStart)) / (i.years - fadeStart);
    fcf *= 1 + g / 100;
    const discount = Math.pow(1 + i.wacc / 100, t);
    const pv = fcf / discount;
    pvSum += pv;
    rows.push({ year: t, growth: g, fcf, discount, pv });
  }
  const terminal = (fcf * (1 + i.terminalGrowth / 100)) / ((i.wacc - i.terminalGrowth) / 100);
  const pvTerminal = terminal / Math.pow(1 + i.wacc / 100, i.years);
  const ev = pvSum + pvTerminal;
  const equity = ev - i.netDebt;
  return { rows, pvSum, terminal, pvTerminal, ev, equity, perShare: equity / i.shares, terminalShare: pvTerminal / ev };
}

/** Standardannahmen für das DCF-Modell aus den Unternehmensdaten. */
export function dcfDefaults(d: FundData): { inputs: DcfInputs | null; note: string | null } {
  if (d.isFinancial) return { inputs: null, note: "Für Banken und Versicherungen ist ein Free-Cashflow-DCF nicht aussagekräftig (Kredite/Einlagen verzerren den Cashflow)." };
  const shares = d.shares ?? d.history.at(-1)?.shares ?? null;
  if (!shares) return { inputs: null, note: "Keine Angaben zur Aktienanzahl." };
  const hist = d.history.filter((h) => h.fcf != null);
  const lastFcf = d.freeCashflow ?? hist.at(-1)?.fcf ?? null;
  // Basis: Durchschnitt aus TTM und den letzten zwei Jahren glättet Ausreißer
  const sample = [lastFcf, ...hist.slice(-2).map((h) => h.fcf)].filter((v): v is number => v != null);
  const base = sample.length ? sample.reduce((a, b) => a + b, 0) / sample.length : null;
  if (base == null || base <= 0) return { inputs: null, note: "Negativer oder fehlender Free Cashflow – ein DCF-Modell ist hier nicht sinnvoll." };

  const revs = d.history.filter((h) => h.revenue != null);
  const revCagr = revs.length >= 3 ? cagr(revs[0].revenue, revs.at(-1)!.revenue, revs.length - 1) : null;
  const est = [d.growth5y, revCagr, d.revenueGrowth].filter((v): v is number => v != null && isFinite(v));
  const growth = clamp(est.length ? est.reduce((a, b) => a + b, 0) / est.length : 5, 0, 20);

  // WACC: Eigenkapitalkosten nach CAPM (4 % + Beta × 5 %), Fremdkapital 4,5 % nach 25 % Steuern
  const beta = clamp(d.beta ?? 1, 0.6, 2);
  const ke = 4 + beta * 5;
  const e = d.marketCap ?? d.price * shares;
  const debt = (d.totalDebt ?? 0) * d.fx;
  const wacc = clamp((e * ke + debt * 4.5 * 0.75) / (e + debt || 1), 6.5, 13);
  const netDebt = ((d.totalDebt ?? 0) - (d.totalCash ?? 0)) * d.fx;
  return {
    inputs: { baseFcf: base * d.fx, growth: Math.round(growth * 10) / 10, terminalGrowth: 2.5, wacc: Math.round(wacc * 10) / 10, netDebt, shares, years: 10 },
    note: null,
  };
}

// --- Ampel ----------------------------------------------------------------------
export function scoreFundamentals(d: FundData): FundScore {
  const m: Metric[] = [];
  const add = (category: Category, label: string, value: string, rating: Rating | null, note: string) => m.push({ category, label, value, rating, note });
  const fcfYield = d.freeCashflow != null && d.marketCap ? ((d.freeCashflow * d.fx) / d.marketCap) * 100 : null;
  const { inputs, note } = dcfDefaults(d);
  const fair = inputs ? dcf(inputs)?.perShare ?? null : null;
  const dcfGap = fair != null ? (fair / d.price - 1) * 100 : null;
  const target = d.targetMean != null ? (d.targetMean / d.price - 1) * 100 : null;

  // Bewertung
  add("Bewertung", "KGV (erwartet)", x(d.forwardPE), d.forwardPE != null && d.forwardPE <= 0 ? "schlecht" : lo(d.forwardPE, 15, 25), "Kurs ÷ erwarteter Gewinn je Aktie. Unter 15 günstig, über 25 teuer.");
  add("Bewertung", "KGV (letzte 12 Monate)", x(d.trailingPE), d.trailingPE != null && d.trailingPE <= 0 ? "schlecht" : lo(d.trailingPE, 15, 25), "Kurs ÷ Gewinn je Aktie der letzten 12 Monate.");
  if (!d.isFinancial) {
    add("Bewertung", "PEG", x(d.peg, 2), d.peg != null && d.peg <= 0 ? null : lo(d.peg, 1, 2), "KGV im Verhältnis zum Gewinnwachstum. Unter 1 gilt als günstig.");
    add("Bewertung", "EV/EBITDA", x(d.evToEbitda), d.evToEbitda != null && d.evToEbitda <= 0 ? null : lo(d.evToEbitda, 10, 16), "Unternehmenswert inkl. Schulden ÷ operatives Ergebnis vor Abschreibungen.");
    add("Bewertung", "KUV", x(d.priceToSales), lo(d.priceToSales, 2, 5), "Börsenwert ÷ Umsatz.");
    add("Bewertung", "Free-Cashflow-Rendite", pct(fcfYield), hi(fcfYield, 5, 2), "Free Cashflow ÷ Börsenwert. Über 5 % attraktiv.");
    add("Bewertung", "DCF: fairer Wert vs. Kurs", dcfGap == null ? "–" : `${dcfGap > 0 ? "+" : ""}${pct(dcfGap, 0)}`, hi(dcfGap, 15, -15), "Abweichung des DCF-Werts (Standardannahmen) vom aktuellen Kurs.");
  } else {
    add("Bewertung", "KBV", x(d.priceToBook, 2), lo(d.priceToBook, 1.2, 2.5), "Kurs ÷ Buchwert je Aktie – bei Banken/Versicherungen die wichtigste Kennzahl.");
  }
  add("Bewertung", "Analysten-Kursziel", target == null ? "–" : `${target > 0 ? "+" : ""}${pct(target, 0)}${d.analystCount ? ` (${d.analystCount} Analysten)` : ""}`, hi(target, 15, 0), "Durchschnittliches Kursziel der Analysten im Vergleich zum Kurs.");

  // Wachstum
  const revs = d.history.filter((h) => h.revenue != null);
  const revCagr = revs.length >= 3 ? cagr(revs[0].revenue, revs.at(-1)!.revenue, revs.length - 1) : null;
  add("Wachstum", "Umsatzwachstum (Vorjahr)", pct(d.revenueGrowth), hi(d.revenueGrowth, 10, 3), "Umsatzveränderung zum Vorjahresquartal.");
  add("Wachstum", `Umsatzwachstum p. a. (${revs.length ? revs.length - 1 : "–"} J.)`, pct(revCagr), hi(revCagr, 10, 3), "Durchschnittliches jährliches Umsatzwachstum der letzten Jahre.");
  add("Wachstum", "Gewinnwachstum (Vorjahr)", pct(d.earningsGrowth), hi(d.earningsGrowth, 10, 0), "Gewinnveränderung zum Vorjahresquartal.");
  add("Wachstum", "Erwartetes Gewinnwachstum p. a.", pct(d.growth5y), hi(d.growth5y, 10, 5), "Analystenschätzung für die nächsten Jahre.");

  // Profitabilität
  if (!d.isFinancial) add("Profitabilität", "Bruttomarge", pct(d.grossMargin), hi(d.grossMargin, 40, 20), "Anteil des Umsatzes nach Herstellungskosten – zeigt Preissetzungsmacht.");
  add("Profitabilität", "Operative Marge", pct(d.operatingMargin), hi(d.operatingMargin, 15, 5), "Operatives Ergebnis ÷ Umsatz.");
  add("Profitabilität", "Nettomarge", pct(d.profitMargin), hi(d.profitMargin, 10, 3), "Gewinn ÷ Umsatz.");
  add("Profitabilität", "Eigenkapitalrendite (ROE)", pct(d.roe), d.isFinancial ? hi(d.roe, 12, 8) : hi(d.roe, 15, 8), "Gewinn ÷ Eigenkapital.");

  // Finanzkraft
  if (!d.isFinancial) {
    const netDebt = d.totalDebt != null && d.totalCash != null ? d.totalDebt - d.totalCash : null;
    const nde = netDebt != null && d.ebitda ? netDebt / d.ebitda : null;
    add("Finanzkraft", "Nettoverschuldung / EBITDA", netDebt != null && netDebt < 0 ? "Nettocash" : x(nde), netDebt != null && netDebt < 0 ? "gut" : d.ebitda != null && d.ebitda <= 0 ? "schlecht" : lo(nde, 1.5, 3), "In wie vielen Jahren die Schulden aus dem operativen Ergebnis getilgt wären. Unter 1,5 solide.");
    add("Finanzkraft", "Verschuldungsgrad (Schulden/EK)", pct(d.debtToEquity, 0), lo(d.debtToEquity, 50, 150), "Finanzschulden im Verhältnis zum Eigenkapital.");
    add("Finanzkraft", "Liquidität (Current Ratio)", x(d.currentRatio, 2), hi(d.currentRatio, 1.5, 1), "Kurzfristige Vermögenswerte ÷ kurzfristige Schulden. Über 1,5 komfortabel.");
  }

  // Cashflow
  if (!d.isFinancial) {
    const fcfMargin = d.freeCashflow != null && d.revenue ? (d.freeCashflow / d.revenue) * 100 : null;
    const recent = d.history.slice(-4).filter((h) => h.fcf != null);
    const positive = recent.filter((h) => h.fcf! > 0).length;
    const ni = d.history.at(-1)?.netIncome;
    const conv = d.freeCashflow != null && ni != null && ni > 0 ? d.freeCashflow / ni : null;
    add("Cashflow", "Free-Cashflow-Marge", pct(fcfMargin), hi(fcfMargin, 10, 3), "Free Cashflow ÷ Umsatz.");
    add("Cashflow", "Positiver Free Cashflow", recent.length ? `${positive} von ${recent.length} Jahren` : "–", recent.length ? (positive === recent.length ? "gut" : positive >= recent.length - 1 ? "mittel" : "schlecht") : null, "Wie verlässlich das Unternehmen Geld verdient.");
    add("Cashflow", "Cash-Conversion (FCF/Gewinn)", x(conv, 2), hi(conv, 0.8, 0.5), "Wie viel des Buchgewinns als echtes Geld ankommt. Über 0,8 gut.");
  }

  // Dividende (Info, fließt nicht in die Ampel ein)
  add("Dividende", "Dividendenrendite", pct(d.dividendYield), null, "Jährliche Dividende ÷ Kurs.");
  add("Dividende", "Ausschüttungsquote", pct(d.payoutRatio, 0), d.payoutRatio == null ? null : d.payoutRatio > 90 ? "schlecht" : d.payoutRatio > 60 ? "mittel" : "gut", "Anteil des Gewinns, der als Dividende ausgezahlt wird. Über 90 % auf Dauer kaum haltbar.");

  const val = (r: Rating) => (r === "gut" ? 100 : r === "mittel" ? 50 : 0);
  const cats = (Object.keys(CATEGORY_WEIGHTS) as Category[]).map((name) => {
    const rated = m.filter((x) => x.category === name && x.rating);
    return { name, weight: CATEGORY_WEIGHTS[name], score: rated.length ? Math.round(rated.reduce((a, x) => a + val(x.rating!), 0) / rated.length) : null };
  });
  const used = cats.filter((c) => c.weight > 0 && c.score != null);
  const rated = m.filter((x) => x.rating && x.category !== "Dividende").length;
  const score = used.length && rated >= 5 ? Math.round(used.reduce((a, c) => a + c.score! * c.weight, 0) / used.reduce((a, c) => a + c.weight, 0)) : null;
  const light: Light = score == null ? "keine Daten" : score >= 65 ? "grün" : score >= 45 ? "gelb" : "rot";
  const strengths = m.filter((x) => x.rating === "gut" && x.category !== "Dividende").slice(0, 4).map((x) => `${x.label}: ${x.value}`);
  const weaknesses = m.filter((x) => x.rating === "schlecht").slice(0, 4).map((x) => `${x.label}: ${x.value}`);
  return { light, score, categories: cats.filter((c) => c.weight > 0), metrics: m, strengths, weaknesses, dcfDefaults: inputs, dcfNote: note, dcfFair: fair };
}
