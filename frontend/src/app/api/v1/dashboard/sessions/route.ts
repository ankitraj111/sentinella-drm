import { NextResponse } from "next/server";
import { getState } from "@/lib/cloudEngine";

export async function GET(req: Request) {
  void req.headers;
  return NextResponse.json(getState().sessions.slice(0, 25), {
    headers: { "Cache-Control": "no-store" },
  });
}
