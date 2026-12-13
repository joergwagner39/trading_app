"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import SearchBox from "./SearchBox";
import Ticker from "./Ticker";

const LINKS = [
  { href: "/", key: "F1", label: "Briefing", icon: "☀" },
  { href: "/watchlist", key: "F2", label: "Watchlist", icon: "★" },
  { href: "/screener", key: "F3", label: "Screener", icon: "⚲" },
  { href: "/sectors", key: "F4", label: "Sektoren", icon: "▦" },
  { href: "/news", key: "F5", label: "News", icon: "▤" },
];

/** Börsenstatus Xetra (9–17:30) und NYSE (15:30–22:00) in Berliner Zeit. */
function marketState(d: Date) {
  const parts = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "";
  const m = Number(parts.find((p) => p.type === "hour")?.value) * 60 + Number(parts.find((p) => p.type === "minute")?.value);
  const workday = !["Sa", "So"].includes(wd.replace(".", ""));
  return { xetra: workday && m >= 540 && m < 1050, nyse: workday && m >= 930 && m < 1320 };
}

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const isOn = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Tastenkürzel: F1–F4 wechseln die Ansicht, „/“ springt in die Befehlszeile
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const l = LINKS.find((x) => x.key === e.key);
      if (l && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        router.push(l.href);
        return;
      }
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>(".topbar .search input")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const st = now ? marketState(now) : null;
  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="brand-mark">TR</span>
          <span>TRENDRADAR</span>
        </Link>
        <nav className="toplinks">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={isOn(l.href) ? "on" : ""}>
              <kbd>{l.key}</kbd>
              {l.label}
            </Link>
          ))}
        </nav>
        <SearchBox placeholder="Befehl / Titel suchen – z. B. NVDA, SAP, Rheinmetall …" />
        <div className="status">
          {st && (
            <>
              <span className={st.xetra ? "open" : ""}>● XETRA</span>
              <span className={st.nyse ? "open" : ""}>● NYSE</span>
            </>
          )}
          <time suppressHydrationWarning>
            {now ? now.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin" }) : "--:--:--"}
          </time>
        </div>
      </header>
      <Ticker />
      <nav className="bottomnav">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={isOn(l.href) ? "on" : ""}>
            <span aria-hidden>{l.icon}</span>
            {l.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
