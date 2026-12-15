import type { Smz } from "@/lib/smz";
import { fmtNum, fmtPct, fmtPrice } from "@/lib/format";

const de = (d: string) => new Date(d + "T00:00:00Z").toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });

/** Smart Money Zones nach DiCarlo – dieselbe Logik wie der TradingView-Indikator. */
export default function SmzCard({ z, price, currency }: { z: Smz; price: number; currency: string }) {
  const status =
    z.zone === "gescheitert"
      ? { cls: "dead", text: "Setup gescheitert – Schlusskurs unter der Smart Money Zone." }
      : z.zone === "smz"
        ? { cls: "smz", text: "Kurs in der Smart Money Zone." }
        : z.zone === "ibz"
          ? { cls: "ibz", text: "Kurs in der Institutional Buy Zone." }
          : { cls: "over", text: `Kurs ${fmtPct(z.distPct, 1)} über der Institutional Buy Zone.` };
  const rows = [
    { name: "Swing High (0)", v: z.high, note: de(z.highDate) },
    { name: "Institutional Buy Zone", v: z.ibzTop, v2: z.mid, note: "0,618 – 0,786", cls: "ibz" },
    { name: "Smart Money Zone", v: z.mid, v2: z.smzBot, note: "0,786 – 0,826", cls: "smz" },
    { name: "Swing Low (1)", v: z.low, note: de(z.lowDate) },
  ];
  return (
    <section className="card">
      <h2>Smart Money Zones</h2>
      <p className="muted small">
        Nach Peter DiCarlo: Fib vom Swing Low zum jüngsten bedeutenden Swing High. Zone gilt seit {de(z.since)}. Eigene Umsetzung, keine Anlageberatung.
      </p>
      <p className={`smz-status ${status.cls}`}>{status.text}</p>
      <ul className="smz-levels">
        {rows.map((r) => (
          <li key={r.name} className={r.cls ?? ""}>
            <div>
              <b>{r.name}</b>
              <small className="muted">{r.note}</small>
            </div>
            <div className="num">
              {r.v2 != null ? `${fmtNum(r.v2)} – ${fmtNum(r.v)}` : fmtNum(r.v)}
              {r.v2 == null && <small className="muted">{fmtPct((r.v / price - 1) * 100)}</small>}
            </div>
          </li>
        ))}
      </ul>
      {z.zone !== "gescheitert" && (
        <p className="muted small">
          Stop nach DiCarlo knapp unter der Smart Money Zone: <b>{fmtPrice(z.smzBot, currency)}</b> ({fmtPct((z.smzBot / price - 1) * 100)}).
        </p>
      )}
    </section>
  );
}
