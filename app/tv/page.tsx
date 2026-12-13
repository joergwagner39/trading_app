"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { fromTradingViewSymbol } from "@/lib/tvsymbols";

/** Ziel für Klicks in TradingView-Widgets: leitet auf die passende Aktienseite weiter. */
export default function TvRedirect() {
  const router = useRouter();
  useEffect(() => {
    const tv = new URLSearchParams(window.location.search).get("tvwidgetsymbol");
    router.replace(tv ? `/stock/${encodeURIComponent(fromTradingViewSymbol(tv))}` : "/");
  }, [router]);
  return <p className="muted loading">Öffne Titel…</p>;
}
