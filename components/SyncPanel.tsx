"use client";
import { useState } from "react";
import { syncActions, useSyncState } from "@/lib/watchlist";

/** Watchlist auf allen Geräten gleich halten (über einen privaten Sync-Code). */
export default function SyncPanel() {
  const s = useSyncState();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const label =
    s.status === "ok" ? "☁ Synchronisiert" : s.status === "verbinde" ? "☁ Gleiche ab…" : s.status === "fehler" ? "☁ Sync-Fehler" : s.status === "nicht eingerichtet" ? "☁ Sync nicht eingerichtet" : "☁ Geräte-Sync";
  const pretty = (c: string) => c.match(/.{1,4}/g)!.join("-");

  return (
    <>
      <button className={`btn ${s.status === "ok" ? "sync-ok" : s.status === "fehler" || s.status === "nicht eingerichtet" ? "sync-bad" : ""}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {label}
      </button>
      {open && (
        <section className="card tvsync">
          <h2>Watchlist auf allen Geräten</h2>
          {s.status === "nicht eingerichtet" && (
            <p className="error small">
              Auf dem Server ist noch kein Speicher eingerichtet. In Vercel: Projekt → <b>Storage</b> → <b>„Upstash for Redis“</b> (kostenlos) anlegen und mit diesem
              Projekt verbinden, danach einmal neu veröffentlichen. Bis dahin bleibt die Liste nur auf diesem Gerät.
            </p>
          )}
          {s.status === "fehler" && <p className="error small">Abgleich fehlgeschlagen: {s.error}</p>}
          {s.code ? (
            <>
              <p className="small">
                Dein Sync-Code: <b className="sync-code">{pretty(s.code)}</b>
              </p>
              <p className="muted small">
                Auf jedem weiteren Gerät (Handy, PC, App auf dem Homescreen) hier „Mit Code verbinden“ wählen und diesen Code eingeben. Änderungen werden automatisch
                übertragen{s.at ? ` · zuletzt abgeglichen ${new Date(s.at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr` : ""}.
              </p>
              <div className="row-actions">
                <button className="btn" onClick={() => syncActions.now()}>Jetzt abgleichen</button>
                <button className="btn ghost" onClick={() => navigator.clipboard?.writeText(s.code!).catch(() => {})}>Code kopieren</button>
                <button className="btn ghost" onClick={() => confirm("Sync auf diesem Gerät beenden? Die Liste bleibt hier gespeichert.") && syncActions.disable()}>Trennen</button>
              </div>
            </>
          ) : (
            <div className="grid2 inner">
              <div>
                <h3 style={{ marginTop: 0 }}>Erstes Gerät</h3>
                <p className="muted small">Legt einen privaten Code an und speichert die Watchlist dieses Geräts auf dem Server.</p>
                <button className="btn" onClick={() => syncActions.enable()}>Sync einschalten</button>
              </div>
              <div>
                <h3 style={{ marginTop: 0 }}>Weiteres Gerät</h3>
                <p className="muted small">Code vom ersten Gerät eingeben – die Liste von dort wird übernommen.</p>
                <div className="row-actions">
                  <input className="earn-search" placeholder="XXXX-XXXX-XXXX" value={input} onChange={(e) => setInput(e.target.value)} />
                  <button className="btn" disabled={input.replace(/[^A-Za-z0-9]/g, "").length < 12} onClick={() => syncActions.connect(input)}>Mit Code verbinden</button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}
