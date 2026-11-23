"use client";
import { useMemo, useState } from "react";
import { useJson } from "@/lib/useJson";
import { dcf, type Category, type DcfInputs, type FundData, type FundScore, type Light } from "@/lib/valuation";
import { fmtNum, fmtPct } from "@/lib/format";

const CUR: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", GBp: "p", CHF: "CHF", DKK: "DKK" };
const big = (v: number | null | undefined, cur: string) => {
  if (v == null || !isFinite(v)) return "–";
  const a = Math.abs(v);
  const c = CUR[cur] ?? cur;
  if (a >= 1e12) return `${fmtNum(v / 1e12, 2)} Bio. ${c}`;
  if (a >= 1e9) return `${fmtNum(v / 1e9, 2)} Mrd. ${c}`;
  if (a >= 1e6) return `${fmtNum(v / 1e6, 1)} Mio. ${c}`;
  return `${fmtNum(v, 0)} ${c}`;
};

export const LIGHT_LABEL: Record<Light, string> = { grün: "Stark", gelb: "Solide / gemischt", rot: "Schwach", "keine Daten": "Zu wenig Daten" };

export function LightDot({ light, size = 12 }: { light: Light; size?: number }) {
  return <span className={`ldot ${light === "keine Daten" ? "none" : light}`} style={{ width: size, height: size }} title={`Fundamental: ${LIGHT_LABEL[light]}`} />;
}

export default function FundamentalCard({ symbol }: { symbol: string }) {
  const { data, error, loading } = useJson<{ data: FundData; score: FundScore }>(`/api/fundamentals/${encodeURIComponent(symbol)}`);
  if (loading && !data) return <section className="card"><h2>Fundamentalanalyse</h2><p className="muted">Lade Fundamentaldaten…</p></section>;
  if (error || !data) return <section className="card"><h2>Fundamentalanalyse</h2><p className="muted">Keine Fundamentaldaten verfügbar.</p></section>;
  const { data: d, score: s } = data;

  return (
    <section className="card fund">
      <div className="fund-head">
        <div className="traffic" aria-label={`Ampel: ${s.light}`}>
          {(["rot", "gelb", "grün"] as const).map((c) => (
            <span key={c} className={`lamp ${c} ${s.light === c ? "on" : ""}`} />
          ))}
        </div>
        <div>
          <h2 style={{ margin: 0 }}>Fundamentalanalyse: {LIGHT_LABEL[s.light]}</h2>
          <p className="muted small" style={{ margin: 0 }}>
            {s.score != null ? <>Score {s.score}/100 · </> : null}
            {d.industry || d.sector}
            {d.isFinancial ? " · bewertet mit Banken-/Versicherungs-Kennzahlen" : ""}
            {d.demo ? " · Demo-Daten" : ""}
          </p>
        </div>
      </div>

      <div className="fund-cats">
        {s.categories.map((c) => (
          <div key={c.name} className="fcat">
            <small>{c.name}</small>
            <span className="fbar"><i className={c.score == null ? "" : c.score >= 65 ? "grün" : c.score >= 45 ? "gelb" : "rot"} style={{ width: `${c.score ?? 0}%` }} /></span>
            <b>{c.score ?? "–"}</b>
          </div>
        ))}
      </div>

      <div className="grid2 inner">
        <div>
          <h3>Stärken</h3>
          {s.strengths.length ? <ul className="sw pos">{s.strengths.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="muted small">–</p>}
        </div>
        <div>
          <h3>Schwächen</h3>
          {s.weaknesses.length ? <ul className="sw neg">{s.weaknesses.map((t) => <li key={t}>{t}</li>)}</ul> : <p className="muted small">–</p>}
        </div>
      </div>

      <details className="fold">
        <summary>Detaillierte Aufstellung</summary>
        <Details d={d} s={s} />
      </details>

      <details className="fold">
        <summary>DCF-Modell (fairer Wert){s.dcfFair != null ? ` · ${fmtNum(s.dcfFair)} ${CUR[d.currency] ?? d.currency} je Aktie` : ""}</summary>
        {s.dcfDefaults ? <Dcf d={d} defaults={s.dcfDefaults} /> : <p className="muted">{s.dcfNote}</p>}
      </details>
      <p className="muted small" style={{ marginTop: 10 }}>Daten: Yahoo Finance. Automatische Einschätzung – keine Anlageberatung.</p>
    </section>
  );
}

function Details({ d, s }: { d: FundData; s: FundScore }) {
  const cats = Array.from(new Set(s.metrics.map((m) => m.category))) as Category[];
  return (
    <>
      <table className="ftable">
        <tbody>
          {cats.map((c) => (
            <FragmentRows key={c} cat={c} s={s} />
          ))}
        </tbody>
      </table>
      {d.history.length > 0 && (
        <>
          <h3>Entwicklung ({d.finCurrency})</h3>
          <div className="table-wrap">
            <table className="ftable hist">
              <thead>
                <tr>
                  <th>Jahr</th><th>Umsatz</th><th>Nettogewinn</th><th>EBITDA</th><th>Free Cashflow</th><th>Nettoschulden</th>
                </tr>
              </thead>
              <tbody>
                {d.history.map((h) => (
                  <tr key={h.year}>
                    <td>{h.year}</td>
                    <td>{big(h.revenue, d.finCurrency)}</td>
                    <td className={(h.netIncome ?? 0) < 0 ? "neg" : ""}>{big(h.netIncome, d.finCurrency)}</td>
                    <td>{big(h.ebitda, d.finCurrency)}</td>
                    <td className={(h.fcf ?? 0) < 0 ? "neg" : ""}>{big(h.fcf, d.finCurrency)}</td>
                    <td>{h.debt != null && h.cash != null ? big(h.debt - h.cash, d.finCurrency) : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function FragmentRows({ cat, s }: { cat: Category; s: FundScore }) {
  const rows = s.metrics.filter((m) => m.category === cat);
  return (
    <>
      <tr className="fcat-row">
        <th colSpan={3}>
          {cat}
          {cat === "Dividende" ? <span className="muted small"> (nur Info, fließt nicht in die Ampel ein)</span> : null}
        </th>
      </tr>
      {rows.map((m) => (
        <tr key={m.label}>
          <td>
            <span className={`rdot ${m.rating ?? "none"}`} /> {m.label}
            <small className="muted fnote">{m.note}</small>
          </td>
          <td className="fval">{m.value}</td>
          <td className="frat">{m.rating ?? "–"}</td>
        </tr>
      ))}
    </>
  );
}

function Dcf({ d, defaults }: { d: FundData; defaults: DcfInputs }) {
  const [inp, setInp] = useState<DcfInputs>(defaults);
  const r = useMemo(() => dcf(inp), [inp]);
  const cur = CUR[d.currency] ?? d.currency;
  const gap = r ? (r.perShare / d.price - 1) * 100 : null;
  const set = (k: keyof DcfInputs) => (e: React.ChangeEvent<HTMLInputElement>) => setInp((p) => ({ ...p, [k]: +e.target.value }));
  const sens = useMemo(() => {
    const ws = [-1, -0.5, 0, 0.5, 1].map((dw) => Math.round((inp.wacc + dw) * 10) / 10);
    const gs = [-1, -0.5, 0, 0.5, 1].map((dg) => Math.round((inp.terminalGrowth + dg) * 10) / 10);
    return { ws, gs, v: ws.map((w) => gs.map((g) => dcf({ ...inp, wacc: w, terminalGrowth: g })?.perShare ?? null)) };
  }, [inp]);

  return (
    <div className="dcf">
      <div className="dcf-inputs">
        <Slider label="Wachstum Free Cashflow (Jahr 1–5)" value={inp.growth} min={-5} max={30} step={0.5} unit="% p. a." onChange={set("growth")} />
        <Slider label="Kapitalkosten (WACC)" value={inp.wacc} min={5} max={15} step={0.1} unit="%" onChange={set("wacc")} />
        <Slider label="Ewiges Wachstum (ab Jahr 11)" value={inp.terminalGrowth} min={0} max={4} step={0.1} unit="%" onChange={set("terminalGrowth")} />
        <button className="btn ghost small" onClick={() => setInp(defaults)}>Standardannahmen</button>
      </div>

      {!r ? (
        <p className="error">Mit diesen Annahmen nicht berechenbar (WACC muss über dem ewigen Wachstum liegen).</p>
      ) : (
        <>
          <div className="dcf-result">
            <div>
              <small>Fairer Wert je Aktie</small>
              <b>{fmtNum(r.perShare)} {cur}</b>
            </div>
            <div>
              <small>Aktueller Kurs</small>
              <b>{fmtNum(d.price)} {cur}</b>
            </div>
            <div>
              <small>{gap! >= 0 ? "Unterbewertet um" : "Überbewertet um"}</small>
              <b className={gap! >= 0 ? "pos" : "neg"}>{fmtPct(Math.abs(gap!), 0)}</b>
            </div>
            <div>
              <small>Kaufen mit 20 % Sicherheitsmarge unter</small>
              <b>{fmtNum(r.perShare * 0.8)} {cur}</b>
            </div>
          </div>

          <h3>Rechenweg</h3>
          <table className="ftable calc">
            <tbody>
              <tr><td>Basis Free Cashflow (Ø TTM + letzte 2 Jahre)</td><td>{big(inp.baseFcf, d.currency)}</td></tr>
              <tr><td>Summe Barwerte Jahre 1–{inp.years}</td><td>{big(r.pvSum, d.currency)}</td></tr>
              <tr><td>+ Barwert Endwert (ewiges Wachstum {fmtNum(inp.terminalGrowth, 1)} %)</td><td>{big(r.pvTerminal, d.currency)} <small className="muted">({fmtPct(r.terminalShare * 100, 0)} des Werts)</small></td></tr>
              <tr><td>= Unternehmenswert</td><td>{big(r.ev, d.currency)}</td></tr>
              <tr><td>− Nettoschulden {inp.netDebt < 0 ? "(Nettocash wird addiert)" : ""}</td><td>{big(inp.netDebt, d.currency)}</td></tr>
              <tr><td>= Eigenkapitalwert</td><td>{big(r.equity, d.currency)}</td></tr>
              <tr><td>÷ Aktien</td><td>{fmtNum(inp.shares / 1e6, 1)} Mio.</td></tr>
              <tr className="sum"><td>= Fairer Wert je Aktie</td><td>{fmtNum(r.perShare)} {cur}</td></tr>
            </tbody>
          </table>

          <h3>Prognose</h3>
          <div className="table-wrap">
            <table className="ftable hist">
              <thead>
                <tr><th>Jahr</th><th>Wachstum</th><th>Free Cashflow</th><th>Abzinsung</th><th>Barwert</th></tr>
              </thead>
              <tbody>
                {r.rows.map((row) => (
                  <tr key={row.year}>
                    <td>{new Date().getFullYear() + row.year - 1}</td>
                    <td>{fmtPct(row.growth, 1)}</td>
                    <td>{big(row.fcf, d.currency)}</td>
                    <td>÷ {fmtNum(row.discount, 3)}</td>
                    <td>{big(row.pv, d.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Sensitivität: fairer Wert je Aktie</h3>
          <div className="table-wrap">
            <table className="ftable sens">
              <thead>
                <tr>
                  <th>WACC ↓ / ewiges Wachstum →</th>
                  {sens.gs.map((g) => <th key={g}>{fmtNum(g, 1)} %</th>)}
                </tr>
              </thead>
              <tbody>
                {sens.ws.map((w, i) => (
                  <tr key={w}>
                    <th>{fmtNum(w, 1)} %</th>
                    {sens.v[i].map((v, j) => (
                      <td key={j} className={v == null ? "" : v >= d.price * 1.15 ? "cell-up" : v <= d.price * 0.85 ? "cell-down" : "cell-mid"}>
                        {v == null ? "–" : fmtNum(v, 0)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">Grün: mehr als 15 % über dem Kurs, Rot: mehr als 15 % darunter. Ein DCF reagiert stark auf die Annahmen – am besten mehrere Szenarien durchspielen.</p>
        </>
      )}
    </div>
  );
}

function Slider({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }) {
  return (
    <label className="slider">
      <span>{label}: <b>{fmtNum(value, 1)} {unit}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={onChange} />
    </label>
  );
}
