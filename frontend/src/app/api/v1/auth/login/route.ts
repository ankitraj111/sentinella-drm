import { NextResponse } from "next/server";
import { issueJwt } from "@/lib/cloudEngine";

export async function POST(req: Request) {
  const body = (await req.json()) as { email?: string; password?: string };
  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";

  if (
    (email === "secops@sentinella.dev" || email === "secops@sentinella.apple") &&
    password === "Sentinella!2026"
  ) {
    return NextResponse.json({
      token: issueJwt(email, "SECOPS_ADMIN"),
      email,
      role: "SECOPS_ADMIN",
      expiresInSeconds: 3600,
    });
  }
  if (
    (email === "auditor@sentinella.dev" || email === "auditor@sentinella.apple") &&
    password === "Auditor!2026"
  ) {
    return NextResponse.json({
      token: issueJwt(email, "AUDITOR"),
      email,
      role: "AUDITOR",
      expiresInSeconds: 3600,
    });
  }

  return NextResponse.json(
    {
      errorCode: "INVALID_OPERATOR_CREDENTIALS",
      message: "Invalid SecOps operator credentials",
    },
    { status: 401 }
  );
}
