import { NextResponse } from "next/server";
import { verifyJwt } from "@/lib/cloudEngine";

export async function GET(req: Request) {
  const principal = verifyJwt(req.headers.get("authorization"));
  if (!principal) {
    return NextResponse.json({ errorCode: "OPERATOR_AUTH_REQUIRED" }, { status: 401 });
  }
  return NextResponse.json(principal);
}
