import "server-only";
import { DEMO, cached, getHistory, normalizeSymbol, searchNews, type NewsItem } from "./data";

export type TitleNewsItem = NewsItem & { source: "Yahoo Finance" | "Google News (deutsch)" };
export type TitleNews = { symbol: string; name: string; query: string; items: TitleNewsItem[]; links: { label: string; url: string }[] };

/** Firmenname ohne Rechtsform – für die Suche („Rheinmetall AG“ → „Rheinmetall“). */
export function searchName(name: string): string {
  return name
    .replace(/\b(Aktiengesellschaft|AG|SE|N\.?V\.?|S\.?A\.?|plc|PLC|Inc\.?|Incorporated|Corporation|Corp\.?|Co\.?|KGaA|& Co\.?|Holdings?|Group|Ltd\.?|Limited|GmbH|ASA|A\/S|Oyj|AB|S\.p\.A\.?|Class [A-C]|Registered Shares?)\b/g, "")
    .replace(/[,.()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s&-]+$/, "");
}

const decode = (s: string) =>
  s.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Deutschsprachige Schlagzeilen über den RSS-Feed von Google News. */
async function googleNews(query: string): Promise<TitleNewsItem[]> {
  return cached(`gn:${query}`, 15 * 60_000, async () => {
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=de&gl=DE&ceid=DE:de`;
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (Trendradar)" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const xml = await res.text();
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 25).map((m, i) => {
      const tag = (t: string) => decode(m[1].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`))?.[1] ?? "");
      const publisher = tag("source");
      let title = tag("title");
      if (publisher && title.endsWith(` - ${publisher}`)) title = title.slice(0, -publisher.length - 3);
      const d = new Date(tag("pubDate"));
      return {
        id: `gn-${i}-${tag("guid")}`,
        title,
        publisher: publisher || "Google News",
        link: tag("link"),
        time: isNaN(+d) ? new Date().toISOString() : d.toISOString(),
        source: "Google News (deutsch)" as const,
      };
    });
  });
}

export async function getTitleNews(raw: string): Promise<TitleNews> {
  const symbol = normalizeSymbol(raw);
  let name = symbol;
  try {
    name = (await getHistory(symbol, 6 * 3600_000)).name;
  } catch {}
  const short = searchName(name) || symbol;
  const query = `${short} Aktie`;
  const [bySym, byName, german] = await Promise.all([
    searchNews(symbol, 20).catch(() => []),
    short !== symbol ? searchNews(short, 20).catch(() => []) : Promise.resolve([]),
    DEMO ? Promise.resolve([]) : googleNews(query).catch(() => []),
  ]);
  const seen = new Set<string>();
  const items: TitleNewsItem[] = [];
  for (const n of [...bySym.map((x) => ({ ...x, source: "Yahoo Finance" as const })), ...byName.map((x) => ({ ...x, source: "Yahoo Finance" as const })), ...german]) {
    const key = n.title.toLowerCase().replace(/\W+/g, " ").trim().slice(0, 80);
    if (seen.has(key) || seen.has(n.link)) continue;
    seen.add(key);
    seen.add(n.link);
    items.push(n);
  }
  items.sort((a, b) => b.time.localeCompare(a.time));
  const q = encodeURIComponent(short);
  return {
    symbol,
    name,
    query,
    items: items.slice(0, 60),
    links: [
      { label: "Google News", url: `https://news.google.com/search?q=${encodeURIComponent(query)}&hl=de&gl=DE&ceid=DE:de` },
      { label: "finanzen.net", url: `https://www.finanzen.net/suchergebnis.asp?_search=${q}` },
      { label: "onvista", url: `https://www.onvista.de/suche/?searchValue=${q}` },
      { label: "TradingView", url: `https://de.tradingview.com/symbols/${encodeURIComponent(symbol.split(".")[0])}/news/` },
    ],
  };
}
