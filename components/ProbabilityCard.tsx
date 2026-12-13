"use client";
import type { Probability } from "@/lib/probability";
import { STATS } from "@/lib/probability";
import { SIGNALS, SIGNAL_KEYS, shrunk } from "@/lib/signals";
import { fmtNum, fmtPct, fmtPrice } from "@/lib/format";

const pct = (p: number | null | undefined, d = 0) => (p == null ? "–" : `${(p * 100).toFixed(d).replace(".", ",")} %`);
const pts = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1).replace(".", ",")} Pkt.`;

type Bin = { from: number; to: number; n: number; pred: number | null; actual: number | null };
type Val = { trainBase: number; testBase: number; bins: Bin[] };

export default function ProbabilityCard({ prob, currency }: { prob: Probability; currency: string }) {
  const res = prob.levels.filter((l) => l.kind === "resistance");
  const sup = prob.levels.filter((l) => l.kind === "support");
  const val20 = STATS.validation["20"] as Val | undefined;
  const h20 = STATS.horizons["20"];
  const h10 = STATS.horizons["10"];

  return (
    <section className="card">
      <h2>Muster &amp; Wahrscheinlichkeit</h2>
      <p className="muted small">
        Wie oft lag der Kurs nach diesen Mustern später höher? Ausgewertet über {STATS.universe} Aktien und {fmtNum(STATS.observations, 0)} Handelstage
        ({STATS.from.slice(0, 4)}–{STATS.to.slice(0, 4)}).
      </p>

      <div className="prob-rows">
        <ProbRow label="10 Handelstage" p={prob.p10} base={prob.base10} />
        <ProbRow label="20 Handelstage" p={prob.p20} base={prob.base20} />
      </div>

      <div className="grid2 inner">
        <div>
          <h3 style={{ marginTop: 0 }}>Erkannte Muster (letzte 5 Tage)</h3>
          {prob.signals.length === 0 && <p className="muted">Kein Muster aktiv – es gilt die Basisrate.</p>}
          <ul className="patterns">
            {prob.signals.map((s) => (
              <li key={s.key} className={s.bias === "bull" ? "up" : "down"}>
                <b>
                  {s.label} {s.bias === "bull" ? "▲" : "▼"}
                </b>
                <small>
                  {s.group} · {s.daysAgo === 0 ? "heute" : s.daysAgo === 1 ? "gestern" : `vor ${s.daysAgo} Tagen`} · {s.desc}
                </small>
                <small>
                  Historisch 20 T später höher: <b>{pct(s.up20)}</b> von {fmtNum(s.n20, 0)} Fällen
                  {s.avg20 != null && <> (Ø {fmtPct(s.avg20 * 100, 1)})</>} · Einfluss{" "}
                  <b className={s.edge20 >= 0.5 ? "pos" : s.edge20 <= -0.5 ? "neg" : ""}>{pts(s.edge20)}</b>
                </small>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 style={{ marginTop: 0 }}>Unterstützungen &amp; Widerstände</h3>
          <ul className="levels">
            {res.map((l, i) => (
              <Lvl key={`r${i}`} l={l} currency={currency} />
            ))}
            <li className="price">— aktueller Kurs —</li>
            {sup.map((l, i) => (
              <Lvl key={`s${i}`} l={l} currency={currency} />
            ))}
          </ul>
        </div>
      </div>

      <details className="prob-details">
        <summary>Wie zuverlässig ist das?</summary>
        <p className="small">
          Ohne Muster steigt eine Aktie im Schnitt in <b>{pct(h20.base)}</b> der 20-Tage-Zeiträume (10 Tage: {pct(h10.base)}) – das ist die Basisrate. Die meisten
          klassischen Muster verschieben diese Quote nur um wenige Prozentpunkte. Mehrere gleichzeitige Muster werden kombiniert, aber gedämpft, weil sie oft
          gemeinsam auftreten.
        </p>
        {val20 && (
          <>
            <p className="small">
              Kontrolle: Statistik nur bis {String(STATS.validation.split ?? "")} gezählt, danach an den späteren Daten geprüft (Basisrate dort {pct(val20.testBase)}).
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Vorhersage 20 T</th>
                    <th>Fälle</th>
                    <th>Ø vorhergesagt</th>
                    <th>tatsächlich höher</th>
                  </tr>
                </thead>
                <tbody>
                  {val20.bins.filter((b) => b.n >= 20).map((b) => (
                    <tr key={b.from}>
                      <td>
                        {pct(b.from)} – {pct(b.to)}
                      </td>
                      <td>{fmtNum(b.n, 0)}</td>
                      <td>{pct(b.pred, 1)}</td>
                      <td>{pct(b.actual, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <h3>Alle Muster im Überblick</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Muster</th>
                <th>Fälle</th>
                <th>höher 10 T</th>
                <th>höher 20 T</th>
                <th>Ø 20 T</th>
                <th>Einfluss</th>
              </tr>
            </thead>
            <tbody>
              {SIGNAL_KEYS.map((k) => ({ k, s20: h20.signals[k], s10: h10.signals[k] }))
                .filter((x) => x.s20?.n)
                .sort((a, b) => (b.s20!.up ?? 0) - (a.s20!.up ?? 0))
                .map(({ k, s20, s10 }) => {
                  const e = (shrunk(s20!, h20.base) - h20.base) * 100;
                  return (
                    <tr key={k}>
                      <td>
                        {SIGNALS[k].label} <span className={SIGNALS[k].bias === "bull" ? "pos" : "neg"}>{SIGNALS[k].bias === "bull" ? "▲" : "▼"}</span>
                      </td>
                      <td>{fmtNum(s20!.n, 0)}</td>
                      <td>{pct(s10?.up)}</td>
                      <td>{pct(s20!.up)}</td>
                      <td>{s20!.avg != null ? fmtPct(s20!.avg * 100, 1) : "–"}</td>
                      <td className={e >= 0.5 ? "pos" : e <= -0.5 ? "neg" : ""}>{pts(e)}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          ▲/▼ zeigt die klassische Lesart des Musters, „Einfluss“ was die Daten tatsächlich zeigen. Die Liste enthält heutige Index-Werte (Überlebende), das schönt
          die Basisrate etwas. Statistik aus der Vergangenheit – keine Prognose und keine Anlageberatung. Stand der Statistik: {STATS.generatedAt.slice(0, 10)}.
        </p>
      </details>
    </section>
  );
}

function ProbRow({ label, p, base }: { label: string; p: number; base: number }) {
  const d = (p - base) * 100;
  return (
    <div className="prob-row">
      <b>{label}</b>
      <div className="prob-bar" role="img" aria-label={`Steigend ${pct(p)}, fallend ${pct(1 - p)}`}>
        <span className="up" style={{ width: `${p * 100}%` }}>
          ▲ {pct(p)}
        </span>
        <span className="down">{pct(1 - p)} ▼</span>
        <i className="base" style={{ left: `${base * 100}%` }} title={`Basisrate ${pct(base)}`} />
      </div>
      <small>
        steigend {pct(p)} · fallend {pct(1 - p)} · Basisrate {pct(base)} ({pts(d)})
      </small>
    </div>
  );
}

function Lvl({ l, currency }: { l: Probability["levels"][number]; currency: string }) {
  return (
    <li className={l.kind}>
      <span>{l.label}</span>
      <span className="num">
        {fmtPrice(l.price, currency)} <small className="muted">{fmtPct(l.dist, 1)}</small>
      </span>
    </li>
  );
}
