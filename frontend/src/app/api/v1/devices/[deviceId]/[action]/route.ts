import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getState, recordEvent, verifyJwt } from "@/lib/cloudEngine";

export async function POST(
  req: Request,
  context: { params: Promise<{ deviceId: string; action: string }> }
) {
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

  const { deviceId, action } = await context.params;
  const state = getState();
  const existing = state.devices.get(deviceId);
  if (!existing) {
    return NextResponse.json({ error: "Device not found" }, { status: 404 });
  }

  if (action === "revoke") {
    const updated = { ...existing, status: "REVOKED" as const, lastSeenAt: new Date().toISOString() };
    state.devices.set(deviceId, updated);
    state.revokedSerials.add(existing.certSerial.toUpperCase());
    recordEvent({
      eventId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      deviceId,
      ipAddress: "127.0.0.1",
      threatType: "CERT_REVOKED_ACTION",
      severity: "HIGH",
      endpoint: `/api/v1/devices/${deviceId}/revoke`,
      latencyMs: 0.42,
      message: `X.509 certificate ${existing.certSerial} added to CRL by ${principal.email}`,
      metadata: { certSerial: existing.certSerial, operator: principal.email },
    });
    return NextResponse.json(updated);
  }

  if (action === "restore") {
    const updated = { ...existing, status: "ACTIVE" as const, lastSeenAt: new Date().toISOString() };
    state.devices.set(deviceId, updated);
    state.revokedSerials.delete(existing.certSerial.toUpperCase());
    recordEvent({
      eventId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      deviceId,
      ipAddress: "127.0.0.1",
      threatType: "DEVICE_REGISTERED",
      severity: "INFO",
      endpoint: `/api/v1/devices/${deviceId}/restore`,
      latencyMs: 0.35,
      message: `X.509 certificate ${existing.certSerial} restored from CRL by ${principal.email}`,
      metadata: { certSerial: existing.certSerial, operator: principal.email },
    });
    return NextResponse.json(updated);
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
