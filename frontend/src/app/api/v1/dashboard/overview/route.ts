import { NextResponse } from "next/server";
import { buildOverview } from "@/lib/cloudEngine";

export async function GET(req: Request) {
  void req.headers;
  return NextResponse.json(buildOverview(), {
    headers: { "Cache-Control": "no-store" },
  });
}
