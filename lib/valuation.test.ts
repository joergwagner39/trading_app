import { test } from "node:test";
import assert from "node:assert/strict";
import { dcf, dcfDefaults, scoreFundamentals, type FundData } from "./valuation.ts";

test("DCF: konstantes Wachstum = Gordon-Formel", () => {
  // Wachstum = ewiges Wachstum → Wert = FCF1 / (WACC − g)
  const r = dcf({ baseFcf: 100, growth: 2, terminalGrowth: 2, wacc: 8, netDebt: 0, shares: 10, years: 10 })!;
  const gordon = (100 * 1.02) / 0.06;
  assert.ok(Math.abs(r.ev - gordon) < 1e-6, `${r.ev} vs ${gordon}`);
  assert.ok(Math.abs(r.perShare - gordon / 10) < 1e-6);
});

test("DCF: Nettoschulden mindern den Wert, Fade-Phase endet beim ewigen Wachstum", () => {
  const a = dcf({ baseFcf: 100, growth: 10, terminalGrowth: 2.5, wacc: 9, netDebt: 0, shares: 10, years: 10 })!;
  const b = dcf({ baseFcf: 100, growth: 10, terminalGrowth: 2.5, wacc: 9, netDebt: 500, shares: 10, years: 10 })!;
  assert.ok(Math.abs(a.perShare - b.perShare - 50) < 1e-9);
  assert.equal(a.rows[4].growth, 10);
  assert.ok(Math.abs(a.rows[9].growth - 2.5) < 1e-9);
  assert.equal(dcf({ baseFcf: -5, growth: 5, terminalGrowth: 2, wacc: 8, netDebt: 0, shares: 1, years: 10 }), null);
  assert.equal(dcf({ baseFcf: 5, growth: 5, terminalGrowth: 9, wacc: 8, netDebt: 0, shares: 1, years: 10 }), null);
});

const base: FundData = {
  symbol: "TEST", name: "Test AG", currency: "EUR", finCurrency: "EUR", fx: 1, price: 100, marketCap: 10_000, shares: 100,
  sector: "Software & IT", industry: "Software", isFinancial: false,
  trailingPE: 14, forwardPE: 12, peg: 0.9, priceToBook: 3, priceToSales: 1.5, evToEbitda: 8,
  dividendYield: 2, payoutRatio: 40, beta: 1, revenueGrowth: 12, earningsGrowth: 15, growth5y: 11,
  grossMargin: 60, operatingMargin: 25, profitMargin: 18, roe: 22, debtToEquity: 30, currentRatio: 2,
  totalCash: 2000, totalDebt: 1000, ebitda: 3000, freeCashflow: 900, revenue: 5000, targetMean: 125, analystCount: 20, recommendation: "buy",
  history: [2021, 2022, 2023, 2024].map((year, k) => ({ year, revenue: 3500 + k * 500, netIncome: 700 + k * 80, ebitda: 2500, operatingIncome: 1000, fcf: 700 + k * 70, ocf: 900, capex: -200, equity: 4000, debt: 1000, cash: 2000, shares: 100 })),
};

test("Ampel grün bei starkem, günstigem Unternehmen", () => {
  const s = scoreFundamentals(base);
  assert.equal(s.light, "grün", `Score ${s.score}`);
  assert.ok(s.dcfFair != null && s.dcfFair > 0);
});

test("Ampel rot bei teurem, verschuldetem Verlustbringer", () => {
  const s = scoreFundamentals({
    ...base, trailingPE: -5, forwardPE: 60, peg: 4, priceToSales: 9, evToEbitda: 40, revenueGrowth: -6, earningsGrowth: -30, growth5y: 1,
    grossMargin: 15, operatingMargin: -2, profitMargin: -5, roe: -8, debtToEquity: 300, currentRatio: 0.7, totalDebt: 9000, totalCash: 200, ebitda: 900,
    freeCashflow: -300, targetMean: 80, history: base.history.map((h) => ({ ...h, fcf: -100 })),
  });
  assert.equal(s.light, "rot", `Score ${s.score}`);
  assert.ok(s.dcfNote?.includes("Negativer"));
});

test("Banken: kein DCF, KBV statt EV/EBITDA", () => {
  const s = scoreFundamentals({ ...base, isFinancial: true });
  assert.equal(s.dcfDefaults, null);
  assert.ok(s.metrics.some((m) => m.label === "KBV"));
  assert.ok(!s.metrics.some((m) => m.label === "EV/EBITDA"));
});

test("Währungsumrechnung im DCF (Bilanz in USD, Kurs in EUR)", () => {
  const d = dcfDefaults({ ...base, finCurrency: "USD", fx: 0.9 }).inputs!;
  const d1 = dcfDefaults(base).inputs!;
  assert.ok(Math.abs(d.baseFcf - d1.baseFcf * 0.9) < 1e-9);
});
