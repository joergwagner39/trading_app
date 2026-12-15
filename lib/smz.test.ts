import { test } from "node:test";
import assert from "node:assert/strict";
import { smartMoneyZone } from "./smz.ts";
import type { Candle } from "./indicators.ts";

/** Tageskerzen entlang eines Streckenzugs (Kerzen ±1 % um den Schluss). */
function path(points: number[], bars = 40): Candle[] {
  const out: Candle[] = [];
  const d = new Date("2020-01-01T00:00:00Z");
  for (let k = 1; k < points.length; k++)
    for (let j = 1; j <= bars; j++) {
      const c = points[k - 1] + ((points[k] - points[k - 1]) * j) / bars;
      d.setUTCDate(d.getUTCDate() + 1);
      out.push({ time: d.toISOString().slice(0, 10), open: c, high: c * 1.01, low: c * 0.99, close: c, volume: 1 });
    }
  return out;
}

test("Swing Low = Tief nach dem letzten großen Rücksetzer, Zonen als Fib", () => {
  // 20 → 40 (Hoch) → 22 (−45 %) → 100 (Swing High) → 75
  const z = smartMoneyZone(path([20, 40, 22, 100, 75]))!;
  assert.ok(z);
  assert.ok(Math.abs(z.high - 101) < 0.01, `High ${z.high}`);
  assert.ok(Math.abs(z.low - 22 * 0.99) < 0.3, `Low ${z.low}`);
  const r = z.high - z.low;
  assert.ok(Math.abs(z.ibzTop - (z.high - 0.618 * r)) < 1e-9);
  assert.ok(Math.abs(z.mid - (z.high - 0.786 * r)) < 1e-9);
  assert.ok(Math.abs(z.smzBot - (z.high - 0.826 * r)) < 1e-9);
  assert.equal(z.zone, "darüber");
});

test("Kurs in der Zone bzw. darunter gescheitert", () => {
  assert.equal(smartMoneyZone(path([20, 40, 22, 100, 47]))!.zone, "ibz");
  assert.equal(smartMoneyZone(path([20, 40, 22, 100, 37]))!.zone, "smz");
  assert.equal(smartMoneyZone(path([20, 40, 22, 100, 25]))!.zone, "gescheitert");
});

test("kleine Gegenbewegungen unter 30 % beenden die Welle nicht", () => {
  // 20 → 60 → 50 (−17 %) → 100: Swing Low bleibt bei 20
  const z = smartMoneyZone(path([30, 20, 60, 50, 100, 90]))!;
  assert.ok(Math.abs(z.low - 20 * 0.99) < 0.3, `Low ${z.low}`);
});
