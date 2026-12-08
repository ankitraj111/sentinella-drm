import { NextResponse } from "next/server";
import { evaluateLicenseRequest } from "@/lib/cloudEngine";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const result = evaluateLicenseRequest({
    method: "POST",
    path: "/api/v1/drm/license",
    deviceId: req.headers.get("x-device-id") || "unknown",
    certSerial: req.headers.get("x-client-cert-serial") || "",
    timestamp: req.headers.get("x-timestamp") || "",
    nonce: req.headers.get("x-nonce") || "",
    signature: req.headers.get("x-signature") || "",
    rawBody,
    ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1",
  });
  return NextResponse.json(result.body, { status: result.status });
}
