import { NextResponse } from "next/server";
import { getSectors } from "@/lib/sectors";

export const maxDuration = 60;

export async function GET() {
  try {
    return NextResponse.json(await getSectors(), { headers: { "Cache-Control": "s-maxage=300, stale-while-revalidate=3600" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
