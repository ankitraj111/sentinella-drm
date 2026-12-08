import { NextResponse } from "next/server";
import { getState } from "@/lib/cloudEngine";

export async function GET(req: Request) {
  void req.headers;
  return NextResponse.json(Array.from(getState().devices.values()), {
    headers: { "Cache-Control": "no-store" },
  });
}
