import { NextResponse, type NextRequest } from "next/server";
import { getTitleNews } from "@/lib/titlenews";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const symbol = req.nextUrl.searchParams.get("symbol") ?? "";
  if (!symbol) return NextResponse.json({ error: "symbol fehlt" }, { status: 400 });
  try {
    return NextResponse.json(await getTitleNews(symbol), { headers: { "Cache-Control": "s-maxage=600, stale-while-revalidate=3600" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
