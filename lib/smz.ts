// Smart Money Zones nach Peter DiCarlo (Lektion „Drawing Smart Money Zones On Any Chart“),
// dieselbe Logik wie der TradingView-Indikator `smart_money_zones.pine`:
//   Swing High = jüngstes bedeutendes Hoch (kein höheres Hoch im halben Jahr davor),
//   Swing Low  = Tief vor der letzten großen Welle (davor ein Rücksetzer ≥ 30 %),
//   Fib vom Swing Low (1) zum Swing High (0):
//     Institutional Buy Zone 0,618–0,786, Smart Money Zone 0,786–0,826.
// Eigene Umsetzung, nicht der Original-Indikator. Keine Anlageberatung.
import type { Candle } from "./indicators.ts";

export const SMZ_LEVELS = { ibz: 0.618, mid: 0.786, smz: 0.826 } as const;

export type SmzZone = "darüber" | "ibz" | "smz" | "gescheitert";

export type Smz = {
  high: number;
  highDate: string;
  low: number;
  lowDate: string;
  ibzTop: number; // 0,618
  mid: number; // 0,786
  smzBot: number; // 0,826 – darunter gescheitert
  zone: SmzZone;
  /** Abstand des Kurses bis zur Oberkante der Institutional Buy Zone in % (0 = in der Zone). */
  distPct: number;
  /** Seit wann die Zone gilt (erster Schluss über 0,618 nach dem Swing Low). */
  since: string;
  /** Kerzen-Indizes (0 = erste Kerze) für das Einzeichnen im Chart */
  highIdx: number;
  lowIdx: number;
  sinceIdx: number;
};

type Opts = { dev?: number; sig?: number; win?: number };

export function smartMoneyZone(candles: Candle[], opts: Opts = {}): Smz | null {
  const dev = (opts.dev ?? 30) / 100;
  const sig = opts.sig ?? 125; // ≈ halbes Jahr Tageskerzen
  const win = opts.win ?? 500; // ≈ 2 Jahre je Welle
  const n = candles.length;
  if (n < 60) return null;
  const bi = n - 1;
  // Offsets wie in Pine: 0 = letzte Kerze
  const H = (i: number) => candles[bi - i].high;
  const L = (i: number) => candles[bi - i].low;
  const C = (i: number) => candles[bi - i].close;
  const T = (i: number) => candles[bi - i].time;

  const lastHigh = () => {
    let s = 0, hv = H(0);
    const lim = Math.min(win, bi);
    for (let i = 0; i <= lim; i++) {
      if (L(i) <= hv * (1 - dev)) break;
      if (H(i) > hv) (hv = H(i)), (s = i);
    }
    return s;
  };
  const legStart = (h: number) => {
    let s = h, lv = L(h);
    const top = H(h), lim = Math.min(h + win, bi);
    for (let i = h + 1; i <= lim; i++) {
      if (H(i) > top || lv <= H(i) * (1 - dev)) break;
      if (L(i) < lv) (lv = L(i)), (s = i);
    }
    return s;
  };
  const prevHigh = (l: number) => {
    let s = l + 1, hv = H(l + 1);
    const lim = Math.min(l + win, bi);
    for (let i = l + 1; i <= lim; i++) {
      if (L(i) < L(l) || L(i) <= hv * (1 - dev)) break;
      if (H(i) > hv) (hv = H(i)), (s = i);
    }
    return s;
  };
  const sigOk = (h: number) => {
    const lim = Math.min(h + sig, bi);
    for (let i = h + 1; i <= lim; i++) if (H(i) > H(h)) return false;
    return true;
  };

  let h = lastHigh();
  let l = legStart(h);
  for (let k = 0; !sigOk(h) && k < 30 && l + 2 < bi; k++) {
    h = prevHigh(l);
    l = legStart(h);
  }
  if (l <= h) return null;

  const high = H(h), low = L(l), r = high - low;
  const ibzTop = high - SMZ_LEVELS.ibz * r;
  const mid = high - SMZ_LEVELS.mid * r;
  const smzBot = high - SMZ_LEVELS.smz * r;
  let start = l;
  for (let i = l - 1; i >= 0; i--) if (C(i) > ibzTop) { start = i; break; }

  let failed = false;
  for (let i = 0; i < h; i++) if (C(i) < smzBot) { failed = true; break; }
  const px = C(0);
  const zone: SmzZone = failed || px < smzBot ? "gescheitert" : px > ibzTop ? "darüber" : px > mid ? "ibz" : "smz";
  const distPct = zone === "darüber" ? (px / ibzTop - 1) * 100 : 0;
  return { high, highDate: T(h), low, lowDate: T(l), ibzTop, mid, smzBot, zone, distPct, since: T(start), highIdx: bi - h, lowIdx: bi - l, sinceIdx: bi - start };
}
