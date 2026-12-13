import { NextResponse, type NextRequest } from "next/server";
import { kvConfigured, kvGet, kvSet } from "@/lib/kv";

// Watchlist geräteübergreifend speichern. Schlüssel ist ein zufälliger Sync-Code,
// den nur deine Geräte kennen.
export type SyncData = { list: string[]; updatedAt: number };

const validCode = (c: string | null): c is string => !!c && /^[A-Za-z0-9]{12,40}$/.test(c);
const key = (code: string) => `trendradar:watchlist:${code}`;
const noStore = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  if (!kvConfigured()) return NextResponse.json({ error: "nicht eingerichtet" }, { status: 501, headers: noStore });
  const code = req.nextUrl.searchParams.get("code");
  if (!validCode(code)) return NextResponse.json({ error: "ungültiger Code" }, { status: 400, headers: noStore });
  try {
    return NextResponse.json((await kvGet<SyncData>(key(code))) ?? { list: null, updatedAt: 0 }, { headers: noStore });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502, headers: noStore });
  }
}

export async function PUT(req: NextRequest) {
  if (!kvConfigured()) return NextResponse.json({ error: "nicht eingerichtet" }, { status: 501, headers: noStore });
  try {
    const body = (await req.json()) as { code?: string; list?: unknown; updatedAt?: number };
    if (!validCode(body.code ?? null)) return NextResponse.json({ error: "ungültiger Code" }, { status: 400, headers: noStore });
    const list = Array.isArray(body.list) ? body.list.filter((s): s is string => typeof s === "string" && /^[\w.^=\-]{1,20}$/.test(s)).slice(0, 300) : null;
    if (!list) return NextResponse.json({ error: "Liste fehlt" }, { status: 400, headers: noStore });
    const data: SyncData = { list, updatedAt: Number(body.updatedAt) || Date.now() };
    await kvSet(key(body.code!), data);
    return NextResponse.json(data, { headers: noStore });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502, headers: noStore });
  }
}
