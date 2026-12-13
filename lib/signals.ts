// Mustererkennung mit Wahrscheinlichkeiten.
//
// An jedem Handelstag wird geprüft, welche technischen Muster und
// Unterstützungen auftreten – nur mit Daten, die an diesem Tag bekannt waren
// (Swing-Hochs/-Tiefs gelten erst nach PIVOT_K Kerzen als bestätigt).
// Die Trefferquoten je Muster (wie oft lag der Kurs 10 bzw. 20 Handelstage
// später höher?) stammen aus scripts/pattern-stats.ts und liegen in
// lib/pattern-stats.json. Mehrere gleichzeitige Muster werden per naive Bayes
// über Log-Odds kombiniert: jede Quote zur Basisrate hin geschrumpft (wenige
// Fälle = wenig Gewicht) und bei mehreren Mustern gedämpft, weil Muster oft
// zusammen auftreten.
//
// Statistik aus der Vergangenheit, keine Prognose und keine Anlageberatung.

import type { Candle } from "./indicators.ts";

export const HORIZONS = [10, 20] as const;
export type Horizon = (typeof HORIZONS)[number];
export const PIVOT_K = 5;
export const RECENT_DAYS = 5; // Muster der letzten 5 Handelstage gelten als „aktuell“
export const SHRINK = 40; // Schrumpfung zur Basisrate (in „Pseudo-Fällen“)

export type Bias = "bull" | "bear";
export type SignalDef = { label: string; group: "Kerze" | "Chart" | "Niveau" | "Momentum" | "Trend"; bias: Bias; desc: string };

export const SIGNALS = {
  // Kerzenmuster
  hammer: { label: "Hammer", group: "Kerze", bias: "bull", desc: "Langer unterer Docht nach Rückgang: Käufer haben das Tief zurückgekauft." },
  bull_engulf: { label: "Bullish Engulfing", group: "Kerze", bias: "bull", desc: "Grüne Kerze umschließt die rote Vortageskerze nach Rückgang." },
  morning_star: { label: "Morning Star", group: "Kerze", bias: "bull", desc: "Drei-Kerzen-Umkehr: große rote, kleine, kräftige grüne Kerze." },
  shooting_star: { label: "Shooting Star", group: "Kerze", bias: "bear", desc: "Langer oberer Docht nach Anstieg: Verkäufer drücken vom Hoch." },
  bear_engulf: { label: "Bearish Engulfing", group: "Kerze", bias: "bear", desc: "Rote Kerze umschließt die grüne Vortageskerze nach Anstieg." },
  evening_star: { label: "Evening Star", group: "Kerze", bias: "bear", desc: "Drei-Kerzen-Umkehr nach oben: große grüne, kleine, kräftige rote Kerze." },
  // Chartmuster
  double_bottom: { label: "Doppelboden (Ausbruch)", group: "Chart", bias: "bull", desc: "Zwei ähnliche Tiefs, Schluss über der Nackenlinie dazwischen." },
  inv_hs: { label: "Inverse Schulter-Kopf-Schulter", group: "Chart", bias: "bull", desc: "Drei Tiefs, das mittlere am tiefsten, Ausbruch über die Nackenlinie." },
  range_break_up: { label: "Ausbruch aus Seitwärtsphase", group: "Chart", bias: "bull", desc: "Schluss über dem Hoch einer engen 20-Tage-Spanne." },
  bull_flag: { label: "Bullische Flagge", group: "Chart", bias: "bull", desc: "Starker Anstieg, kurze flache Pause, Ausbruch nach oben." },
  high_52w: { label: "Neues 52-Wochen-Hoch", group: "Chart", bias: "bull", desc: "Erster Schluss über dem höchsten Kurs der letzten 12 Monate." },
  double_top: { label: "Doppeltop (Bruch)", group: "Chart", bias: "bear", desc: "Zwei ähnliche Hochs, Schluss unter der Nackenlinie dazwischen." },
  hs_top: { label: "Schulter-Kopf-Schulter", group: "Chart", bias: "bear", desc: "Drei Hochs, das mittlere am höchsten, Bruch der Nackenlinie." },
  range_break_down: { label: "Bruch aus Seitwärtsphase", group: "Chart", bias: "bear", desc: "Schluss unter dem Tief einer engen 20-Tage-Spanne." },
  bear_flag: { label: "Bärische Flagge", group: "Chart", bias: "bear", desc: "Starker Abverkauf, kurze flache Erholung, Bruch nach unten." },
  low_52w: { label: "Neues 52-Wochen-Tief", group: "Chart", bias: "bear", desc: "Erster Schluss unter dem tiefsten Kurs der letzten 12 Monate." },
  // Unterstützung / Widerstand
  at_support: { label: "Am Unterstützungsbereich", group: "Niveau", bias: "bull", desc: "Kurs testet ein Niveau, an dem er mindestens 3-mal gedreht hat." },
  at_sma50: { label: "Test SMA 50 Tage", group: "Niveau", bias: "bull", desc: "Tief berührt den 50-Tage-Durchschnitt, Schluss darüber." },
  at_sma200: { label: "Test SMA 200 Tage", group: "Niveau", bias: "bull", desc: "Tief berührt den 200-Tage-Durchschnitt, Schluss darüber." },
  at_sma200w: { label: "Test SMA 200 Wochen", group: "Niveau", bias: "bull", desc: "Tief berührt den 200-Wochen-Durchschnitt, Schluss darüber." },
  at_fib618: { label: "Test Fibonacci 61,8 %", group: "Niveau", bias: "bull", desc: "Rücksetzer auf 61,8 % der letzten Aufwärtswelle." },
  at_poc: { label: "Test Point of Control", group: "Niveau", bias: "bull", desc: "Kurs am Preis mit dem meisten Volumen der letzten 12 Monate." },
  in_smz: { label: "In Smart Money Zone", group: "Niveau", bias: "bull", desc: "Kurs läuft in eine Institutional Buy Zone (Bodenbildung vor starkem Anstieg)." },
  at_resistance: { label: "Am Widerstand", group: "Niveau", bias: "bear", desc: "Kurs testet ein Niveau, an dem er mindestens 3-mal nach unten gedreht hat." },
  // Momentum
  rsi_oversold: { label: "RSI unter 30", group: "Momentum", bias: "bull", desc: "RSI(14) fällt unter 30: stark überverkauft." },
  bull_div: { label: "Bullische RSI-Divergenz", group: "Momentum", bias: "bull", desc: "Tieferes Kurstief, aber höheres RSI-Tief: Abgabedruck lässt nach." },
  golden_cross: { label: "Golden Cross", group: "Momentum", bias: "bull", desc: "SMA 50 kreuzt den SMA 200 von unten." },
  rsi_overbought: { label: "RSI über 70", group: "Momentum", bias: "bear", desc: "RSI(14) steigt über 70: stark überkauft." },
  bear_div: { label: "Bärische RSI-Divergenz", group: "Momentum", bias: "bear", desc: "Höheres Kurshoch, aber tieferes RSI-Hoch: Kaufdruck lässt nach." },
  death_cross: { label: "Death Cross", group: "Momentum", bias: "bear", desc: "SMA 50 kreuzt den SMA 200 von oben." },
  // Trend (Zustand, kein Ereignis)
  trend_up: { label: "Aufwärtstrend", group: "Trend", bias: "bull", desc: "Kurs über steigendem 200-Tage-Durchschnitt." },
  trend_down: { label: "Abwärtstrend", group: "Trend", bias: "bear", desc: "Kurs unter fallendem 200-Tage-Durchschnitt." },
} as const satisfies Record<string, SignalDef>;

export type SignalKey = keyof typeof SIGNALS;
export const SIGNAL_KEYS = Object.keys(SIGNALS) as SignalKey[];
const STATE_SIGNALS = new Set<SignalKey>(["trend_up", "trend_down"]);

export type Level = { price: number; label: string; strength: number; kind: "support" | "resistance"; dist: number };

// ── Indikatoren (Arrays gleicher Länge, null solange zu wenig Daten) ───────

type Num = number | null;

function smaN(v: number[], n: number): Num[] {
  const out: Num[] = new Array(v.length).fill(null);
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    s += v[i];
    if (i >= n) s -= v[i - n];
    if (i >= n - 1) out[i] = s / n;
  }
  return out;
}

function rsiN(c: number[], n = 14): Num[] {
  const out: Num[] = new Array(c.length).fill(null);
  if (c.length <= n) return out;
  let g = 0;
  let l = 0;
  for (let i = 1; i <= n; i++) {
    const d = c[i] - c[i - 1];
    g += Math.max(d, 0);
    l += Math.max(-d, 0);
  }
  let ag = g / n;
  let al = l / n;
  out[n] = al ? 100 - 100 / (1 + ag / al) : 100;
  for (let i = n + 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    ag = (ag * (n - 1) + Math.max(d, 0)) / n;
    al = (al * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = al ? 100 - 100 / (1 + ag / al) : 100;
  }
  return out;
}

function atrN(H: number[], L: number[], C: number[], n = 14): Num[] {
  const out: Num[] = new Array(C.length).fill(null);
  if (C.length < n) return out;
  const tr = C.map((_, i) => (i === 0 ? H[0] - L[0] : Math.max(H[i] - L[i], Math.abs(H[i] - C[i - 1]), Math.abs(L[i] - C[i - 1]))));
  let a = tr.slice(0, n).reduce((x, y) => x + y, 0) / n;
  out[n - 1] = a;
  for (let i = n; i < C.length; i++) {
    a = (a * (n - 1) + tr[i]) / n;
    out[i] = a;
  }
  return out;
}

const mondayKey = (time: string) => {
  const d = new Date(time + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/** SMA über 200 Wochenschlüsse, an jedem Tag mit dem bisherigen Wochenschluss. */
function weeklySma200(T: string[], C: number[]): Num[] {
  const out: Num[] = new Array(C.length).fill(null);
  const done: number[] = [];
  let s = 0; // Summe der letzten 199 abgeschlossenen Wochen
  let week = "";
  for (let i = 0; i < C.length; i++) {
    const w = mondayKey(T[i]);
    if (week && w !== week) {
      done.push(C[i - 1]);
      s += C[i - 1];
      if (done.length > 199) s -= done[done.length - 200];
    }
    week = w;
    if (done.length >= 199) out[i] = (s + C[i]) / 200;
  }
  return out;
}

/** Fasst Preise innerhalb ±tol zu Niveaus zusammen: [Niveau, Anzahl]. */
export function clusters(points: number[], tol = 0.015): [number, number][] {
  const out: { mean: number; pts: number[] }[] = [];
  for (const p of [...points].sort((a, b) => a - b)) {
    const lastC = out[out.length - 1];
    if (lastC && p <= lastC.mean * (1 + tol)) {
      lastC.pts.push(p);
      lastC.mean = lastC.pts.reduce((x, y) => x + y, 0) / lastC.pts.length;
    } else out.push({ mean: p, pts: [p] });
  }
  return out.map((c) => [c.mean, c.pts.length]);
}

/** Point of Control: Preis mit dem meisten Volumen zwischen a und b. */
function poc(H: number[], L: number[], V: number[], a: number, b: number, rows = 50): number | null {
  let hi = -Infinity;
  let lo = Infinity;
  for (let i = a; i <= b; i++) {
    hi = Math.max(hi, H[i]);
    lo = Math.min(lo, L[i]);
  }
  if (!(hi > lo)) return null;
  const step = (hi - lo) / rows;
  const vols = new Array(rows).fill(0);
  for (let i = a; i <= b; i++) {
    const x = Math.min(rows - 1, Math.floor((L[i] - lo) / step));
    const y = Math.min(rows - 1, Math.floor((H[i] - lo) / step));
    const share = V[i] / (y - x + 1);
    for (let k = x; k <= y; k++) vols[k] += share;
  }
  let k = 0;
  for (let j = 1; j < rows; j++) if (vols[j] > vols[k]) k = j;
  return lo + (k + 0.5) * step;
}

const maxR = (a: number[], from: number, to: number) => {
  let m = -Infinity;
  for (let i = Math.max(0, from); i < to; i++) m = Math.max(m, a[i]);
  return m;
};
const minR = (a: number[], from: number, to: number) => {
  let m = Infinity;
  for (let i = Math.max(0, from); i < to; i++) m = Math.min(m, a[i]);
  return m;
};

// ── Signale je Aktie ────────────────────────────────────────────────────────

export type SignalSeries = { events: Set<SignalKey>[]; levels: Level[] };

/** Berechnet für jeden Tag die Signale (Ereignisse) und die aktuellen Unterstützungen/Widerstände. */
export function detectSignals(candles: Candle[]): SignalSeries {
  const T = candles.map((c) => c.time);
  const O = candles.map((c) => c.open);
  const H = candles.map((c) => c.high);
  const L = candles.map((c) => c.low);
  const C = candles.map((c) => c.close);
  const V = candles.map((c) => c.volume || 0);
  const n = C.length;
  const s50 = smaN(C, 50);
  const s200 = smaN(C, 200);
  const s200w = weeklySma200(T, C);
  const r = rsiN(C);
  const a = atrN(H, L, C);
  const K = PIVOT_K;

  const pivHi = new Array<boolean>(n).fill(false);
  const pivLo = new Array<boolean>(n).fill(false);
  for (let i = K; i < n - K; i++) {
    let hi = true;
    let lo = true;
    for (let k = 1; k <= K; k++) {
      if (!(H[i] > H[i - k] && H[i] >= H[i + k])) hi = false;
      if (!(L[i] < L[i - k] && L[i] <= L[i + k])) lo = false;
    }
    pivHi[i] = hi;
    pivLo[i] = lo;
  }

  const lows: number[] = []; // bestätigte Swing-Tiefs (Index)
  const highs: number[] = [];
  const events: Set<SignalKey>[] = Array.from({ length: n }, () => new Set<SignalKey>());
  let activePrev = new Set<SignalKey>(); // Niveau-Zustände am Vortag (für „erster Tag“)
  let pocVal: number | null = null;

  // Smart Money Zones (vereinfacht wie im TradingView-Indikator)
  let lastHigh: number | null = null;
  let lastHighBar = 0;
  let highBroken = true;
  const zones: { top: number; floor: number; t: number; dead?: boolean }[] = [];

  for (let t = 0; t < n; t++) {
    const ev = events[t];
    const j = t - K; // Pivot, der jetzt bestätigt ist
    if (j >= K) {
      if (pivHi[j]) {
        highs.push(j);
        lastHigh = H[j];
        lastHighBar = j;
        highBroken = false;
      }
      if (pivLo[j]) lows.push(j);
    }
    const at = a[t];
    if (t < 30 || at == null) continue;
    const o = O[t], h = H[t], l = L[t], c = C[t];
    const body = Math.abs(c - o);
    const rng = Math.max(h - l, 1e-9);
    const upper = h - Math.max(o, c);
    const lower = Math.min(o, c) - l;
    const declined = C[t - 1] < C[t - 6];
    const rose = C[t - 1] > C[t - 6];

    // Kerzen
    if (declined && lower >= 2 * body && upper <= 0.25 * rng && body >= 0.05 * rng) ev.add("hammer");
    if (rose && upper >= 2 * body && lower <= 0.25 * rng && body >= 0.05 * rng) ev.add("shooting_star");
    const pb = Math.abs(C[t - 1] - O[t - 1]);
    if (declined && C[t - 1] < O[t - 1] && c > o && o <= C[t - 1] && c >= O[t - 1] && body > pb) ev.add("bull_engulf");
    if (rose && C[t - 1] > O[t - 1] && c < o && o >= C[t - 1] && c <= O[t - 1] && body > pb) ev.add("bear_engulf");
    const b2 = C[t - 2] - O[t - 2];
    const b1 = Math.abs(C[t - 1] - O[t - 1]);
    if (C[t - 3] < C[t - 8] && b2 <= -0.6 * at && b1 <= 0.3 * at && c > o && c >= (O[t - 2] + C[t - 2]) / 2) ev.add("morning_star");
    if (C[t - 3] > C[t - 8] && b2 >= 0.6 * at && b1 <= 0.3 * at && c < o && c <= (O[t - 2] + C[t - 2]) / 2) ev.add("evening_star");

    // Doppelboden / Doppeltop
    if (lows.length >= 2) {
      const i1 = lows[lows.length - 2], i2 = lows[lows.length - 1];
      const l1 = L[i1], l2 = L[i2];
      if (i2 - i1 >= 10 && i2 - i1 <= 120 && Math.abs(l2 - l1) / l1 <= 0.03 && t - i2 <= 40) {
        const neck = maxR(H, i1, i2 + 1);
        if (neck >= 1.06 * Math.min(l1, l2) && c > neck && neck >= C[t - 1]) ev.add("double_bottom");
      }
    }
    if (highs.length >= 2) {
      const i1 = highs[highs.length - 2], i2 = highs[highs.length - 1];
      const h1 = H[i1], h2 = H[i2];
      if (i2 - i1 >= 10 && i2 - i1 <= 120 && Math.abs(h2 - h1) / h1 <= 0.03 && t - i2 <= 40) {
        const neck = minR(L, i1, i2 + 1);
        if (neck <= 0.94 * Math.max(h1, h2) && c < neck && neck <= C[t - 1]) ev.add("double_top");
      }
    }
    // Schulter-Kopf-Schulter
    if (lows.length >= 3) {
      const [ia, ib, ic] = lows.slice(-3);
      const A = L[ia], B = L[ib], Cc = L[ic];
      if (ic - ia <= 150 && B < 0.97 * A && B < 0.97 * Cc && Math.abs(A - Cc) / A <= 0.06 && t - ic <= 40) {
        const neck = (maxR(H, ia, ib + 1) + maxR(H, ib, ic + 1)) / 2;
        if (c > neck && neck >= C[t - 1]) ev.add("inv_hs");
      }
    }
    if (highs.length >= 3) {
      const [ia, ib, ic] = highs.slice(-3);
      const A = H[ia], B = H[ib], Cc = H[ic];
      if (ic - ia <= 150 && B > 1.03 * A && B > 1.03 * Cc && Math.abs(A - Cc) / A <= 0.06 && t - ic <= 40) {
        const neck = (minR(L, ia, ib + 1) + minR(L, ib, ic + 1)) / 2;
        if (c < neck && neck <= C[t - 1]) ev.add("hs_top");
      }
    }

    // Seitwärtsphase
    const hh = maxR(H, t - 20, t), ll = minR(L, t - 20, t);
    if ((hh - ll) / ll <= 0.12) {
      if (c > hh && C[t - 1] <= hh) ev.add("range_break_up");
      if (c < ll && C[t - 1] >= ll) ev.add("range_break_down");
    }

    // Flaggen
    if (t >= 26) {
      const fh = maxR(H, t - 7, t), fl = minR(L, t - 7, t);
      const top = C[t - 8], plow = minR(L, t - 25, t - 7);
      if (top >= 1.15 * plow && fh <= top * 1.03 && fl >= top - 0.5 * (top - plow) && c > fh && C[t - 1] <= fh) ev.add("bull_flag");
      const bot = C[t - 8], phigh = maxR(H, t - 25, t - 7);
      if (bot <= 0.87 * phigh && fl >= bot * 0.97 && fh <= bot + 0.5 * (phigh - bot) && c < fl && C[t - 1] >= fl) ev.add("bear_flag");
    }

    // 52 Wochen
    if (t >= 252) {
      const h52 = maxR(H, t - 252, t), l52 = minR(L, t - 252, t);
      if (c > h52 && C[t - 1] <= h52 && maxR(C, t - 20, t) <= h52) ev.add("high_52w");
      if (c < l52 && C[t - 1] >= l52 && minR(C, t - 20, t) >= l52) ev.add("low_52w");
    }

    // Niveaus (Zustände; als Ereignis zählt der erste Tag)
    const state = new Set<SignalKey>();
    for (const [key, m, tol] of [["at_sma50", s50[t], 0.01], ["at_sma200", s200[t], 0.015], ["at_sma200w", s200w[t], 0.02]] as const) {
      if (m && l <= m * (1 + tol) && c >= m * (1 - tol / 2) && C[t - 1] > m) state.add(key);
    }
    if (t >= 260) {
      let hiI = t - 251;
      for (let i = t - 250; i <= t; i++) if (H[i] > H[hiI]) hiI = i;
      if (hiI > t - 240) {
        const loV = minR(L, hiI - 252, hiI + 1);
        if (H[hiI] >= loV * 1.15) {
          const f618 = H[hiI] - 0.618 * (H[hiI] - loV);
          if (l <= f618 * 1.01 && c >= f618 * 0.99) state.add("at_fib618");
        }
      }
      if (t % 5 === 0 || pocVal == null) pocVal = poc(H, L, V, t - 251, t);
      if (pocVal && l <= pocVal * 1.01 && c >= pocVal * 0.99 && C[t - 1] > pocVal) state.add("at_poc");
    }
    const pivPrices = [...lows.filter((i) => i >= t - 500).map((i) => L[i]), ...highs.filter((i) => i >= t - 500).map((i) => H[i])];
    for (const [lvl, cnt] of clusters(pivPrices)) {
      if (cnt < 3) continue;
      if (lvl < C[t - 1] && l <= lvl * 1.01 && c >= lvl * 0.995) state.add("at_support");
      if (lvl > C[t - 1] && h >= lvl * 0.99 && c <= lvl * 1.005) state.add("at_resistance");
    }
    for (const k of state) if (!activePrev.has(k)) ev.add(k);
    activePrev = state;

    // Smart Money Zones
    if (!highBroken && lastHigh != null && c > lastHigh) {
      highBroken = true;
      let loI = lastHighBar;
      for (let i = lastHighBar; i <= t; i++) if (L[i] < L[loI]) loI = i;
      if (c - L[loI] >= 2 * at) {
        const lim = L[loI] + at;
        let s = loI, e = loI;
        while (s > Math.max(loI - 10, 0) && C[s - 1] <= lim && O[s - 1] <= lim) s--;
        while (e < Math.min(loI + 10, t - 1) && C[e + 1] <= lim) e++;
        let top = -Infinity, bodyLo = Infinity;
        for (let i = s; i <= e; i++) {
          top = Math.max(top, O[i], C[i]);
          bodyLo = Math.min(bodyLo, O[i], C[i]);
        }
        zones.push({ top, floor: Math.min(L[loI], bodyLo - 0.3 * at), t });
      }
    }
    for (const z of zones) {
      if (z.dead || t <= z.t) continue;
      if (c < z.floor) z.dead = true;
      else if (l <= z.top && z.top < L[t - 1]) ev.add("in_smz");
    }

    // Momentum
    const rt = r[t], rp = r[t - 1];
    if (rt != null && rp != null) {
      if (rt < 30 && rp >= 30) ev.add("rsi_oversold");
      if (rt > 70 && rp <= 70) ev.add("rsi_overbought");
    }
    if (j >= K && pivLo[j] && lows.length >= 2) {
      const p = lows[lows.length - 2];
      const rj = r[j], rq = r[p];
      if (j - p <= 60 && L[j] < L[p] && rj && rq && rj > rq && rj < 40) ev.add("bull_div");
    }
    if (j >= K && pivHi[j] && highs.length >= 2) {
      const p = highs[highs.length - 2];
      const rj = r[j], rq = r[p];
      if (j - p <= 60 && H[j] > H[p] && rj && rq && rj < rq && rj > 60) ev.add("bear_div");
    }
    const a50 = s50[t], a200 = s200[t], p50 = s50[t - 1], p200 = s200[t - 1];
    if (a50 && a200 && p50 && p200) {
      if (a50 > a200 && p50 <= p200) ev.add("golden_cross");
      if (a50 < a200 && p50 >= p200) ev.add("death_cross");
    }

    // Trend (Zustand)
    const m20 = t >= 20 ? s200[t - 20] : null;
    if (a200 && m20) {
      if (c > a200 && a200 > m20) ev.add("trend_up");
      else if (c < a200 && a200 < m20) ev.add("trend_down");
    }
  }

  // Aktuelle Unterstützungen und Widerstände
  const levels: Omit<Level, "kind" | "dist">[] = [];
  if (n) {
    const pivPrices = [...lows.filter((i) => i >= n - 500).map((i) => L[i]), ...highs.filter((i) => i >= n - 500).map((i) => H[i])];
    for (const [lvl, cnt] of clusters(pivPrices)) if (cnt >= 2) levels.push({ price: lvl, label: `Swing-Niveau (${cnt}× gedreht)`, strength: cnt });
    for (const [label, val] of [["SMA 50 Tage", s50[n - 1]], ["SMA 200 Tage", s200[n - 1]], ["SMA 200 Wochen", s200w[n - 1]]] as const) {
      if (val) levels.push({ price: val, label, strength: 3 });
    }
    if (n >= 252) {
      const pv = poc(H, L, V, n - 252, n - 1);
      if (pv) levels.push({ price: pv, label: "Point of Control (1 J.)", strength: 3 });
      let hiI = n - 252;
      for (let i = n - 251; i < n; i++) if (H[i] > H[hiI]) hiI = i;
      const loV = minR(L, hiI - 252, hiI + 1);
      if (H[hiI] >= loV * 1.15) levels.push({ price: H[hiI] - 0.618 * (H[hiI] - loV), label: "Fibonacci 61,8 %", strength: 2 });
    }
    const live = zones.filter((z) => !z.dead);
    if (live.length) {
      const z = live[live.length - 1];
      levels.push({ price: z.top, label: "Smart Money Zone (Oberkante)", strength: 3 });
      levels.push({ price: z.floor, label: "Smart Money Zone (Stop)", strength: 3 });
    }
  }
  const price = C[n - 1];
  const all: Level[] = levels.map((lv) => ({ ...lv, kind: lv.price < price ? "support" : "resistance", dist: (lv.price / price - 1) * 100 }));
  const sup = all.filter((x) => x.kind === "support").sort((x, y) => y.price - x.price).slice(0, 5);
  const res = all.filter((x) => x.kind === "resistance").sort((x, y) => x.price - y.price).slice(0, 4);
  return { events, levels: [...res.reverse(), ...sup] };
}

/** Muster der letzten RECENT_DAYS Tage plus der aktuelle Trendzustand. */
export function recent(events: Set<SignalKey>[], t: number): Set<SignalKey> {
  const out = new Set<SignalKey>();
  for (let d = Math.max(0, t - RECENT_DAYS + 1); d <= t; d++) for (const k of events[d]) if (!STATE_SIGNALS.has(k)) out.add(k);
  for (const k of events[t] ?? []) if (STATE_SIGNALS.has(k)) out.add(k);
  return out;
}

// ── Statistik ───────────────────────────────────────────────────────────────

export type SignalStat = { n: number; up: number | null; avg: number | null };
export type HorizonStats = { base: number; signals: Partial<Record<SignalKey, SignalStat>> };

const logit = (p: number) => {
  const q = Math.min(Math.max(p, 1e-4), 1 - 1e-4);
  return Math.log(q / (1 - q));
};

/** Trefferquote zur Basisrate hin geschrumpft. */
export const shrunk = (s: SignalStat, base: number) => (s.n && s.up != null ? (s.up * s.n + SHRINK * base) / (s.n + SHRINK) : base);

/** Kombinierte Wahrscheinlichkeit für steigende Kurse. */
export function combine(active: Iterable<SignalKey>, st: HorizonStats): number {
  const keys = [...active].filter((k) => st.signals[k]?.n);
  if (!keys.length) return st.base;
  const edge = keys.reduce((s, k) => s + logit(shrunk(st.signals[k]!, st.base)) - logit(st.base), 0);
  return 1 / (1 + Math.exp(-(logit(st.base) + edge / Math.sqrt(keys.length))));
}
