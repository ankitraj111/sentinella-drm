import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  computeHmacHex,
  deriveDeviceKey,
  evaluateLicenseRequest,
  getState,
} from "@/lib/cloudEngine";

export async function POST(req: Request) {
  const body = (await req.json()) as { scenario?: string; deviceId?: string };
  const deviceId = body.deviceId?.trim() || "iphone-17-pro-001";
  const scenario = (body.scenario || "VALID_FAIRPLAY").toUpperCase();
  const device = getState().devices.get(deviceId);
  const serial = device?.certSerial || "UNKNOWN-SERIAL";

  const payload = JSON.stringify({
    contentId: "apple-vision-spatial-demo",
    drmScheme: "FAIRPLAY_FPS",
    spcPayload: "U1BDLVBBWUxPQUQtMjAyNg==",
  });

  const timestamp = String(
    scenario === "TIMESTAMP_SKEW"
      ? Math.floor(Date.now() / 1000) - 120
      : Math.floor(Date.now() / 1000)
  );
  const nonce =
    scenario === "REPLAY_ATTACK" ? "fixed-replay-nonce-0001" : crypto.randomUUID();

  const bodyHash = crypto.createHash("sha256").update(payload, "utf8").digest("hex");
  const canonical = ["POST", "/api/v1/drm/license", timestamp, nonce, deviceId, bodyHash].join(
    "\n"
  );
  const signature =
    scenario === "INVALID_HMAC"
      ? "deadbeef0000111122223333444455556666777788889999aaaabbbbccccdddd"
      : computeHmacHex(deriveDeviceKey(deviceId), canonical);

  const reqParams = {
    method: "POST",
    path: "/api/v1/drm/license",
    deviceId,
    certSerial: scenario === "INVALID_CERT" ? "0000BAD0000" : serial,
    timestamp,
    nonce,
    signature,
    rawBody: payload,
    ipAddress: "127.0.0.1",
  };

  if (scenario === "REPLAY_ATTACK") {
    evaluateLicenseRequest(reqParams);
  }
  const res = evaluateLicenseRequest(reqParams);
  return NextResponse.json({
    scenario,
    httpStatus: res.status,
    response: JSON.stringify(res.body),
  });
}
