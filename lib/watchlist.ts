"use client";
import { useSyncExternalStore } from "react";

// Watchlist wird im Gerät gespeichert (localStorage) und – wenn ein Sync-Code
// gesetzt ist – zusätzlich auf dem Server, damit alle Geräte dieselbe Liste haben.
const KEY = "watchlist.v1";
const UPDATED = "watchlist.updated.v1";
const CODE = "watchlist.sync.v1";
const DEFAULT = ["SAP.DE", "SIE.DE", "AAPL", "NVDA", "MSFT"];
const listeners = new Set<() => void>();
let current: string[] | null = null;

export type SyncState = { code: string | null; status: "aus" | "verbinde" | "ok" | "fehler" | "nicht eingerichtet"; at: number | null; error?: string };
let sync: SyncState = { code: null, status: "aus", at: null };
const syncListeners = new Set<() => void>();
const setSync = (s: Partial<SyncState>) => {
  sync = { ...sync, ...s };
  syncListeners.forEach((l) => l());
};

const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
  del: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {}
  },
};

function read(): string[] {
  if (current) return current;
  try {
    const raw = ls.get(KEY);
    current = raw ? (JSON.parse(raw) as string[]) : DEFAULT;
  } catch {
    current = DEFAULT;
  }
  return current;
}

function write(list: string[], fromServer = false, updatedAt = Date.now()) {
  current = list;
  ls.set(KEY, JSON.stringify(list));
  ls.set(UPDATED, String(updatedAt));
  listeners.forEach((l) => l());
  if (!fromServer) schedulePush();
}

// ── Server-Abgleich ───────────────────────────────────────────────────────────
let pushTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePush() {
  if (!sync.code) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(push, 600);
}

async function push() {
  const code = sync.code;
  if (!code) return;
  try {
    const res = await fetch("/api/sync", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, list: read(), updatedAt: Number(ls.get(UPDATED)) || Date.now() }),
    });
    if (res.status === 501) return setSync({ status: "nicht eingerichtet" });
    if (!res.ok) throw new Error((await res.json()).error ?? `HTTP ${res.status}`);
    setSync({ status: "ok", at: Date.now(), error: undefined });
  } catch (e) {
    setSync({ status: "fehler", error: (e as Error).message });
  }
}

/** Holt die Liste vom Server; die jüngere Fassung (Server oder Gerät) gewinnt. */
async function pull(preferServer = false) {
  const code = sync.code;
  if (!code) return;
  setSync({ status: "verbinde" });
  try {
    const res = await fetch(`/api/sync?code=${encodeURIComponent(code)}`, { cache: "no-store" });
    if (res.status === 501) return setSync({ status: "nicht eingerichtet" });
    const j = (await res.json()) as { list: string[] | null; updatedAt: number; error?: string };
    if (!res.ok) throw new Error(j.error ?? `HTTP ${res.status}`);
    const localAt = Number(ls.get(UPDATED)) || 0;
    if (j.list && (preferServer || j.updatedAt > localAt)) write(j.list, true, j.updatedAt);
    else if (!j.list || j.updatedAt < localAt) return push();
    setSync({ status: "ok", at: Date.now(), error: undefined });
  } catch (e) {
    setSync({ status: "fehler", error: (e as Error).message });
  }
}

let started = false;
function startSync() {
  if (started || typeof window === "undefined") return;
  started = true;
  const code = ls.get(CODE);
  if (!code) return;
  sync = { code, status: "verbinde", at: null };
  pull();
  // beim Zurückkehren in die App (z. B. vom anderen Gerät geändert) neu abgleichen
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && pull());
}

const newCode = () => {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[b % 31]).join("");
};

export const syncActions = {
  /** Neuen Sync-Code anlegen und die Liste dieses Geräts hochladen. */
  enable: async () => {
    const code = newCode();
    ls.set(CODE, code);
    setSync({ code, status: "verbinde" });
    await push();
  },
  /** Mit einem vorhandenen Code verbinden – die Liste vom Server übernehmen. */
  connect: async (code: string) => {
    const c = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (c.length < 12) return setSync({ status: "fehler", error: "Code zu kurz" });
    ls.set(CODE, c);
    setSync({ code: c, status: "verbinde" });
    await pull(true);
  },
  disable: () => {
    ls.del(CODE);
    setSync({ code: null, status: "aus", at: null, error: undefined });
  },
  now: () => pull(),
};

export function useSyncState(): SyncState {
  return useSyncExternalStore(
    (cb) => {
      startSync();
      syncListeners.add(cb);
      return () => {
        syncListeners.delete(cb);
      };
    },
    () => sync,
    () => sync,
  );
}

const EMPTY: string[] = [];

export function useWatchlist() {
  const list = useSyncExternalStore(
    (cb) => {
      startSync();
      listeners.add(cb);
      const onStorage = (e: StorageEvent) => {
        if (e.key === KEY) {
          current = null;
          cb();
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(cb);
        window.removeEventListener("storage", onStorage);
      };
    },
    read,
    () => EMPTY,
  );
  return {
    list,
    has: (s: string) => list.includes(s),
    add: (s: string) => !list.includes(s) && write([...list, s]),
    remove: (s: string) => write(list.filter((x) => x !== s)),
    toggle: (s: string) => (list.includes(s) ? write(list.filter((x) => x !== s)) : write([...list, s])),
    replace: (l: string[]) => write(Array.from(new Set(l.map((x) => x.trim().toUpperCase()).filter(Boolean)))),
  };
}
