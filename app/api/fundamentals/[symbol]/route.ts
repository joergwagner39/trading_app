import { NextResponse } from "next/server";
import { getFundamentals } from "@/lib/fundamentals";

export async function GET(_req: Request, ctx: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await ctx.params;
  try {
    return NextResponse.json(await getFundamentals(symbol), { headers: { "Cache-Control": "s-maxage=21600, stale-while-revalidate=86400" } });
  } catch (e) {
    return NextResponse.json({ error: `Keine Fundamentaldaten für ${symbol}: ${(e as Error).message}` }, { status: 502 });
  }
}
