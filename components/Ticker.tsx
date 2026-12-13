"use client";
import { fmtNum } from "@/lib/format";
import { TV_TICKER } from "@/lib/tvsymbols";
import TvWidget, { tvLinkConfig } from "./TvWidget";

export const fmtLast = (v: number) => fmtNum(v, v < 10 ? 4 : 2);

/** Laufende Kurszeile unter der Kopfzeile – Live-Kurse von TradingView. */
export default function Ticker() {
  return (
    <div className="ticker" aria-label="Marktübersicht (TradingView)">
      <TvWidget
        widget="ticker-tape"
        config={{
          symbols: TV_TICKER.map((s) => ({ proName: s.tv, title: s.title })),
          showSymbolLogo: false,
          isTransparent: true,
          displayMode: "compact",
          colorTheme: "dark",
          locale: "de_DE",
          ...tvLinkConfig(),
        }}
      />
    </div>
  );
}
