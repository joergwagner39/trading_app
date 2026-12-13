import { NextResponse } from "next/server";
import { getQuotes } from "@/lib/quotes";

export const maxDuration = 30;

export async function GET() {
  try {
    return NextResponse.json(await getQuotes(), { headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=600" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
