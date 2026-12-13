"use client";
import { useState } from "react";
import { useWatchlist } from "@/lib/watchlist";
import { parseTradingViewList, toTradingViewList } from "@/lib/tvsymbols";

/** Watchlist mit TradingView austauschen (über die Export-/Import-Funktion von TradingView). */
export default function TvListSync({ onDone }: { onDone: (msg: string) => void }) {
  const wl = useWatchlist();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const parsed = parseTradingViewList(text);
  const fresh = parsed.symbols.filter((s) => !wl.list.includes(s));

  const readFile = async (f: File | undefined) => f && setText(await f.text());
  const download = () => {
    const blob = new Blob([toTradingViewList(wl.list)], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "trendradar-watchlist.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <button className={`btn ${open ? "on" : ""}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        TradingView ⇄
      </button>
      {open && (
        <section className="card tvsync">
          <h2>Mit TradingView austauschen</h2>
          <div className="grid2 inner">
            <div>
              <h3 style={{ marginTop: 0 }}>Von TradingView übernehmen</h3>
              <ol className="small steps">
                <li>In TradingView rechts die Watchlist öffnen, auf den Listennamen tippen → <b>„Liste exportieren“</b>.</li>
                <li>Die heruntergeladene .txt-Datei hier auswählen – oder den Inhalt unten einfügen.</li>
              </ol>
              <input type="file" accept=".txt,text/plain" onChange={(e) => readFile(e.target.files?.[0])} />
              <textarea
                rows={4}
                placeholder="z. B. ###Tech,NASDAQ:NVDA,NASDAQ:AAPL,###DAX,XETR:SAP,XETR:RHM"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              {parsed.symbols.length > 0 && (
                <>
                  <p className="small">
                    Erkannt: <b>{parsed.symbols.length} Werte</b>
                    {fresh.length < parsed.symbols.length && <> · davon {fresh.length} neu</>}
                    {parsed.sections.length > 0 && <> · Abschnitte: {parsed.sections.join(", ")}</>}
                  </p>
                  <p className="muted small symlist">{parsed.symbols.join(", ")}</p>
                  <div className="row-actions">
                    <button
                      className="btn"
                      disabled={!fresh.length}
                      onClick={() => {
                        wl.replace([...wl.list, ...fresh]);
                        onDone(`${fresh.length} Werte aus TradingView hinzugefügt`);
                        setText("");
                      }}
                    >
                      {fresh.length} hinzufügen
                    </button>
                    <button
                      className="btn ghost"
                      onClick={() => {
                        if (!confirm(`Watchlist durch die ${parsed.symbols.length} Werte aus TradingView ersetzen?`)) return;
                        wl.replace(parsed.symbols);
                        onDone(`Watchlist durch TradingView-Liste ersetzt (${parsed.symbols.length} Werte)`);
                        setText("");
                      }}
                    >
                      Watchlist ersetzen
                    </button>
                  </div>
                </>
              )}
            </div>
            <div>
              <h3 style={{ marginTop: 0 }}>Nach TradingView übertragen</h3>
              <ol className="small steps">
                <li>Datei herunterladen (enthält deine {wl.list.length} Werte im TradingView-Format).</li>
                <li>In TradingView im Watchlist-Menü <b>„Liste importieren“</b> wählen und die Datei hochladen.</li>
              </ol>
              <div className="row-actions">
                <button className="btn" onClick={download} disabled={!wl.list.length}>
                  Datei herunterladen (.txt)
                </button>
                <button
                  className="btn ghost"
                  disabled={!wl.list.length}
                  onClick={() => {
                    navigator.clipboard?.writeText(toTradingViewList(wl.list)).then(
                      () => onDone("TradingView-Liste in die Zwischenablage kopiert"),
                      () => {},
                    );
                  }}
                >
                  Kopieren
                </button>
              </div>
              <p className="muted small symlist">{toTradingViewList(wl.list)}</p>
              <p className="muted small">
                Eine direkte Verbindung zum TradingView-Konto gibt es nicht – TradingView bietet dafür keine Schnittstelle. Der Austausch läuft deshalb per Datei.
              </p>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
