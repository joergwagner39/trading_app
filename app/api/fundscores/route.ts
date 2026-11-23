import { NextResponse, type NextRequest } from "next/server";
import { getFundamentals } from "@/lib/fundamentals";
import { mapLimit, normalizeSymbol } from "@/lib/data";

export const maxDuration = 60;

// Ampel für mehrere Werte (Watchlist): /api/fundscores?symbols=SAP.DE,AAPL
export async function GET(req: NextRequest) {
  const symbols = (req.nextUrl.searchParams.get("symbols") ?? "").split(",").map(normalizeSymbol).filter(Boolean).slice(0, 60);
  const res = await mapLimit(symbols, 6, async (s) => {
    try {
      const { score } = await getFundamentals(s);
      return [s, { light: score.light, score: score.score, fair: score.dcfFair }] as const;
    } catch {
      return [s, null] as const;
    }
  });
  return NextResponse.json(Object.fromEntries(res), { headers: { "Cache-Control": "s-maxage=21600" } });
}
