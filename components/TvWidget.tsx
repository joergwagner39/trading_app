"use client";
import { useEffect, useRef } from "react";

/** Bindet ein offizielles TradingView-Widget ein (Kurse kommen direkt von TradingView). */
export default function TvWidget({ widget, config, className }: { widget: string; config: Record<string, unknown>; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const cfg = JSON.stringify(config);

  useEffect(() => {
    const host = el.current;
    if (!host) return;
    host.innerHTML = '<div class="tradingview-widget-container__widget"></div>';
    const s = document.createElement("script");
    s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${widget}.js`;
    s.async = true;
    s.type = "text/javascript";
    s.innerHTML = cfg;
    host.appendChild(s);
    return () => {
      host.innerHTML = "";
    };
  }, [widget, cfg]);

  return <div ref={el} className={`tradingview-widget-container ${className ?? ""}`} />;
}

/** Klick in einem Widget öffnet unsere Aktienseite (über /tv?tvwidgetsymbol=…). */
export const tvLinkConfig = () => (typeof window === "undefined" ? {} : { largeChartUrl: `${window.location.origin}/tv` });
