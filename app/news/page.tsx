"use client";
import { useState } from "react";
import Link from "next/link";
import { useJson } from "@/lib/useJson";
import { useWatchlist } from "@/lib/watchlist";
import type { FeedItem } from "@/lib/briefing";
import type { TitleNews } from "@/lib/titlenews";
import { relTime } from "@/lib/format";
import DemoNote from "@/components/DemoNote";

export default function NewsPage() {
  const wl = useWatchlist();
  const { data, error, loading } = useJson<{ items: FeedItem[]; demo: boolean }>(
    `/api/newsfeed?symbols=${encodeURIComponent(wl.list.join(","))}`,
    5 * 60_000,
  );
  const [filter, setFilter] = useState("Alle");
  const [title, setTitle] = useState<string | null>(null);
  const items = data?.items ?? [];
  const tags = ["Alle", "Markt", "Watchlist", ...wl.list.filter((s) => items.some((i) => i.tags.includes(s)))];
  const shown = items.filter((i) =>
    filter === "Alle" ? true : filter === "Watchlist" ? i.tags.some((t) => t !== "Markt") : i.tags.includes(filter),
  );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>News</h1>
          <p className="muted">Markt-News und Meldungen zu deinen Watchlist-Werten · aktualisiert alle 5 Minuten</p>
        </div>
      </div>
      {data?.demo && <DemoNote />}
      <section className="card">
        <div className="card-head">
          <h2>News zu Watchlist-Titeln</h2>
          <span className="muted small">Titel anklicken – gezielte Suche auf Deutsch und Englisch</span>
        </div>
        {wl.list.length === 0 ? (
          <p className="muted">Deine Watchlist ist leer. Füge Werte über die <Link href="/watchlist">Watchlist</Link> hinzu.</p>
        ) : (
          <div className="layers" role="group" aria-label="Watchlist-Titel">
            {wl.list.map((s) => (
              <button key={s} className={`chip ${title === s ? "on" : ""}`} onClick={() => setTitle(title === s ? null : s)} aria-pressed={title === s}>
                {s}
              </button>
            ))}
          </div>
        )}
        {title && <TitleNewsPanel symbol={title} />}
      </section>

      <h3>Alle Meldungen</h3>
      <div className="layers" role="group" aria-label="Filter" style={{ marginBottom: 14 }}>
        {tags.map((t) => (
          <button key={t} className={`chip ${filter === t ? "on" : ""}`} onClick={() => setFilter(t)}>
            {t}
            {t !== "Alle" && items.length ? ` (${t === "Watchlist" ? items.filter((i) => i.tags.some((x) => x !== "Markt")).length : items.filter((i) => i.tags.includes(t)).length})` : ""}
          </button>
        ))}
      </div>
      {error && <p className="error">News konnten nicht geladen werden: {error}</p>}
      {loading && !data && <p className="muted loading">Lade News…</p>}
      {data && shown.length === 0 && <p className="muted empty">Keine News gefunden.</p>}
      <section className="card">
        <ul className="news">
          {shown.map((n) => (
            <li key={n.id}>
              <a href={n.link} target="_blank" rel="noopener noreferrer">
                {n.thumbnail && <img src={n.thumbnail} alt="" loading="lazy" />}
                <div>
                  <b>{n.title}</b>
                  <small className="muted">
                    {n.publisher} · {relTime(n.time)}
                  </small>
                </div>
              </a>
              <div className="ntags">
                {n.tags.map((t) =>
                  t === "Markt" ? (
                    <span key={t} className="ntag">Markt</span>
                  ) : (
                    <Link key={t} href={`/stock/${encodeURIComponent(t)}`} className="ntag sym">{t}</Link>
                  ),
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

type Src = "Alle" | "Deutsch" | "Englisch";

function TitleNewsPanel({ symbol }: { symbol: string }) {
  const { data, error, loading } = useJson<TitleNews>(`/api/titlenews?symbol=${encodeURIComponent(symbol)}`, 10 * 60_000);
  const [src, setSrc] = useState<Src>("Alle");
  const items = (data?.items ?? []).filter((n) =>
    src === "Alle" ? true : src === "Deutsch" ? n.source === "Google News (deutsch)" : n.source === "Yahoo Finance",
  );
  const count = (s: Src) => (data?.items ?? []).filter((n) => (s === "Deutsch" ? n.source !== "Yahoo Finance" : n.source === "Yahoo Finance")).length;
  return (
    <div className="titlenews">
      <div className="titlenews-head">
        <div>
          <b>{data?.name ?? symbol}</b> <span className="muted small">{symbol}</span>
          {data && <span className="muted small"> · Suche „{data.query}“</span>}
        </div>
        <div className="row-actions">
          <Link className="btn small" href={`/stock/${encodeURIComponent(symbol)}`}>Analyse →</Link>
        </div>
      </div>
      <div className="filters">
        <div className="seg">
          {(["Alle", "Deutsch", "Englisch"] as Src[]).map((s) => (
            <button key={s} className={src === s ? "on" : ""} onClick={() => setSrc(s)}>
              {s}
              {data && s !== "Alle" ? ` (${count(s)})` : ""}
            </button>
          ))}
        </div>
        {data && (
          <span className="small muted">
            Weitersuchen:{" "}
            {data.links.map((l, i) => (
              <span key={l.label}>
                {i > 0 && " · "}
                <a className="ext" href={l.url} target="_blank" rel="noopener noreferrer">{l.label} ↗</a>
              </span>
            ))}
          </span>
        )}
      </div>
      {loading && !data && <p className="muted">Suche News zu {symbol}…</p>}
      {error && <p className="muted">News konnten nicht geladen werden: {error}</p>}
      {data && items.length === 0 && <p className="muted">Keine Meldungen gefunden.</p>}
      <ul className="news">
        {items.map((n) => (
          <li key={n.id + n.link}>
            <a href={n.link} target="_blank" rel="noopener noreferrer">
              {n.thumbnail && <img src={n.thumbnail} alt="" loading="lazy" />}
              <div>
                <b>{n.title}</b>
                <small className="muted">
                  {n.publisher} · {relTime(n.time)} · {n.source === "Yahoo Finance" ? "EN" : "DE"}
                </small>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
