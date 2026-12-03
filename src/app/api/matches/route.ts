import { NextRequest, NextResponse } from "next/server";
import { clientIpFrom, searchPlayerMatches } from "@/lib/riotSearch";
import { FROZEN } from "@/lib/frozen";

export async function GET(req: NextRequest) {
  if (FROZEN) return NextResponse.json({ error: "MetArenaStats is archived: live match history is no longer available." }, { status: 410 });
  const riotId = req.nextUrl.searchParams.get("riotId")?.trim() ?? "";
  const result = await searchPlayerMatches(riotId, clientIpFrom(req.headers));

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ account: result.account, matches: result.matches });
}
