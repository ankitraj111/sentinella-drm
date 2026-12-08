import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getState, recordEvent, verifyJwt } from "@/lib/cloudEngine";
import type { DeviceRecord } from "@/types/sentinella";

export async function POST(req: Request) {
  const principal = verifyJwt(req.headers.get("authorization"));
  if (!principal) {
    return NextResponse.json(
      { errorCode: "OPERATOR_AUTH_REQUIRED", message: "SecOps Bearer JWT required" },
      { status: 401 }
    );
  }
  if (principal.role !== "SECOPS_ADMIN") {
    return NextResponse.json(
      { errorCode: "INSUFFICIENT_PRIVILEGES", message: "ROLE_SECOPS_ADMIN required" },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    deviceId?: string;
    platform?: string;
    modelIdentifier?: string;
    attestationLevel?: string;
  };
  const deviceId = body.deviceId?.trim() || `apple-device-${crypto.randomUUID().slice(0, 6)}`;
  const platform = (body.platform || "IOS").toUpperCase();
  const modelIdentifier = body.modelIdentifier?.trim() || "iPhone17,2";
  const attestationLevel = (body.attestationLevel || "SECURE_ENCLAVE").toUpperCase() as DeviceRecord["attestationLevel"];

  const serialHex = crypto.randomBytes(8).toString("hex").toUpperCase();
  const fingerprint =
    crypto
      .createHash("sha256")
      .update(`${deviceId}:${serialHex}`)
      .digest("hex")
      .toUpperCase()
      .match(/.{2}/g)
      ?.join(":") || serialHex;

  const now = new Date().toISOString();
  const device: DeviceRecord = {
    deviceId,
    platform,
    modelIdentifier,
    certSerial: serialHex,
    certFingerprint: fingerprint,
    publicKeyPem: "ECDSA-P256-SECURE-ENCLAVE",
    hmacKeyId: "vault:transit/sentinella-device-kek",
    status: "ACTIVE",
    attestationLevel,
    registeredAt: now,
    lastSeenAt: now,
  };

  getState().devices.set(deviceId, device);
  recordEvent({
    eventId: crypto.randomUUID(),
    timestamp: now,
    deviceId,
    ipAddress: "127.0.0.1",
    threatType: "DEVICE_REGISTERED",
    severity: "INFO",
    endpoint: "/api/v1/devices/enroll",
    latencyMs: 1.12,
    message: `Enrolled ${modelIdentifier} (${attestationLevel}) with X.509 serial ${serialHex}`,
    metadata: { operator: principal.email, certSerial: serialHex, platform },
  });

  return NextResponse.json({
    device,
    certificatePem: `-----BEGIN CERTIFICATE-----\n${Buffer.from(`${deviceId}:${serialHex}`).toString("base64")}\n-----END CERTIFICATE-----`,
  });
}
