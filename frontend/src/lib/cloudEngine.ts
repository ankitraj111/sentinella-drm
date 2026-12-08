import crypto from "node:crypto";
import type {
  DashboardOverview,
  DeviceRecord,
  DrmSessionRecord,
  SecurityThreatEvent,
} from "@/types/sentinella";

const MASTER_SEED =
  process.env.SENTINELLA_HMAC_MASTER_SEED ||
  "sentinella-apple-grade-hmac-master-seed-2026";

interface CloudState {
  devices: Map<string, DeviceRecord>;
  sessions: DrmSessionRecord[];
  events: SecurityThreatEvent[];
  latencies: number[];
  nonces: Map<string, number>;
  revokedSerials: Set<string>;
  counters: {
    totalRequests: number;
    licensesIssued: number;
    threatsBlocked: number;
    replayAttacksBlocked: number;
    invalidHmacBlocked: number;
    revokedCertBlocked: number;
    rateLimitBlocked: number;
  };
}

const globalForSentinella = globalThis as unknown as {
  __sentinellaCloudState?: CloudState;
};

function initCloudState(): CloudState {
  const now = Date.now();
  const devices = new Map<string, DeviceRecord>([
    [
      "iphone-17-pro-001",
      {
        deviceId: "iphone-17-pro-001",
        platform: "IOS",
        modelIdentifier: "iPhone17,1",
        certSerial: "91D03DD29D5274D7",
        certFingerprint:
          "E0:FE:5A:72:2F:BC:01:FA:F1:6E:E7:FF:3A:AD:4F:B2:63:BB:54:94:5F:B7:CF:69:98:34:20:03:70:6E:41:BC",
        publicKeyPem: "ECDSA-P256-SECURE-ENCLAVE",
        hmacKeyId: "vault:transit/sentinella-device-kek",
        status: "ACTIVE",
        attestationLevel: "SECURE_ENCLAVE",
        registeredAt: new Date(now - 86_400_000).toISOString(),
        lastSeenAt: new Date(now - 12_000).toISOString(),
      },
    ],
    [
      "macbook-m4-max-002",
      {
        deviceId: "macbook-m4-max-002",
        platform: "MACOS",
        modelIdentifier: "Mac16,1",
        certSerial: "91D03DD29D5274D8",
        certFingerprint:
          "AE:59:5C:E5:A7:52:F6:75:91:23:88:A3:22:62:5A:24:02:2D:A0:AF:68:67:17:34:AB:C0:21:7F:1B:3D:8E:4B",
        publicKeyPem: "ECDSA-P256-SECURE-ENCLAVE",
        hmacKeyId: "vault:transit/sentinella-device-kek",
        status: "ACTIVE",
        attestationLevel: "FAIRPLAY_HW",
        registeredAt: new Date(now - 64_000_000).toISOString(),
        lastSeenAt: new Date(now - 35_000).toISOString(),
      },
    ],
    [
      "apple-tv-4k-003",
      {
        deviceId: "apple-tv-4k-003",
        platform: "TVOS",
        modelIdentifier: "AppleTV14,1",
        certSerial: "91D03DD29D5274D9",
        certFingerprint:
          "BF:6B:B4:20:1D:A3:76:80:3F:FB:A4:F3:CB:46:F2:23:FC:57:7D:79:01:DD:3D:58:53:6A:04:F6:75:C6:71:B9",
        publicKeyPem: "ECDSA-P256-SECURE-ENCLAVE",
        hmacKeyId: "vault:transit/sentinella-device-kek",
        status: "ACTIVE",
        attestationLevel: "APP_ATTEST",
        registeredAt: new Date(now - 42_000_000).toISOString(),
        lastSeenAt: new Date(now - 5_000).toISOString(),
      },
    ],
  ]);

  return {
    devices,
    sessions: [],
    events: [
      {
        eventId: crypto.randomUUID(),
        timestamp: new Date(now - 18_000).toISOString(),
        deviceId: "iphone-17-pro-001",
        ipAddress: "17.253.14.92",
        threatType: "LICENSE_ISSUED",
        severity: "INFO",
        endpoint: "/api/v1/drm/license",
        latencyMs: 1.42,
        message: "FairPlay-style CKC issued via simulated mTLS demo",
        metadata: { contentId: "apple-tv-keynote-4k-hdr", cipher: "AES-256-GCM" },
      },
    ],
    latencies: [1.42],
    nonces: new Map(),
    revokedSerials: new Set(),
    counters: {
      totalRequests: 1,
      licensesIssued: 1,
      threatsBlocked: 0,
      replayAttacksBlocked: 0,
      invalidHmacBlocked: 0,
      revokedCertBlocked: 0,
      rateLimitBlocked: 0,
    },
  };
}

export function getState(): CloudState {
  if (!globalForSentinella.__sentinellaCloudState) {
    globalForSentinella.__sentinellaCloudState = initCloudState();
  }
  return globalForSentinella.__sentinellaCloudState;
}

export function deriveDeviceKey(deviceId: string): Buffer {
  return Buffer.from(
    crypto.hkdfSync(
      "sha256",
      Buffer.from(MASTER_SEED, "utf8"),
      Buffer.from("sentinella-drm-hkdf-v1", "utf8"),
      Buffer.from(`device:${deviceId}`, "utf8"),
      32
    )
  );
}

export function computeHmacHex(key: Buffer, payload: string): string {
  return crypto.createHmac("sha256", key).update(payload, "utf8").digest("hex");
}

export function verifyHmacConstantTime(
  key: Buffer,
  payload: string,
  providedHex: string
): boolean {
  if (!providedHex) return false;
  const expected = computeHmacHex(key, payload);
  const a = Buffer.from(expected.toLowerCase(), "ascii");
  const b = Buffer.from(providedHex.toLowerCase(), "ascii");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function encryptAes256Gcm(key: Buffer, plaintext: Buffer, aad: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, encrypted, tag]).toString("base64");
}

export function issueJwt(email: string, role: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload = Buffer.from(JSON.stringify({ sub: email, role, exp })).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const sig = computeHmacHex(deriveDeviceKey("sentinella-operator-jwt"), signingInput);
  return `${signingInput}.${sig}`;
}

export function verifyJwt(authHeader: string | null): { email: string; role: string } | null {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const signingInput = `${parts[0]}.${parts[1]}`;
  if (!verifyHmacConstantTime(deriveDeviceKey("sentinella-operator-jwt"), signingInput, parts[2])) {
    return null;
  }
  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      sub: string;
      role: string;
      exp: number;
    };
    if (Math.floor(Date.now() / 1000) > claims.exp) return null;
    return { email: claims.sub, role: claims.role };
  } catch {
    return null;
  }
}

export function recordEvent(event: SecurityThreatEvent) {
  const state = getState();
  state.events.unshift(event);
  if (state.events.length > 500) state.events.pop();

  state.latencies.unshift(event.latencyMs);
  if (state.latencies.length > 1000) state.latencies.pop();

  state.counters.totalRequests += 1;
  switch (event.threatType) {
    case "LICENSE_ISSUED":
      state.counters.licensesIssued += 1;
      break;
    case "REPLAY_ATTACK":
      state.counters.threatsBlocked += 1;
      state.counters.replayAttacksBlocked += 1;
      break;
    case "INVALID_HMAC":
      state.counters.threatsBlocked += 1;
      state.counters.invalidHmacBlocked += 1;
      break;
    case "REVOKED_CERT":
    case "INVALID_CERT":
      state.counters.threatsBlocked += 1;
      state.counters.revokedCertBlocked += 1;
      break;
    case "RATE_LIMIT":
      state.counters.threatsBlocked += 1;
      state.counters.rateLimitBlocked += 1;
      break;
    case "TIMESTAMP_SKEW":
      state.counters.threatsBlocked += 1;
      break;
    default:
      break;
  }
}

export function buildOverview(): DashboardOverview {
  const state = getState();
  const sorted = [...state.latencies].sort((a, b) => a - b);
  const avg =
    sorted.length === 0 ? 0 : sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
  const p99 =
    sorted.length === 0
      ? 0
      : sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];

  const allDevices = Array.from(state.devices.values());
  const activeDevices = allDevices.filter((d) => d.status === "ACTIVE").length;
  const revokedDevices = allDevices.filter((d) => d.status === "REVOKED").length;

  return {
    ...state.counters,
    avgLatencyMs: Math.round(avg * 100) / 100,
    p99LatencyMs: Math.round(p99 * 100) / 100,
    activeDevices,
    revokedDevices,
    activeSessions: state.sessions.length,
    infraMode: "vercel-edge",
    generatedAt: new Date().toISOString(),
    recentEvents: state.events.slice(0, 30),
  };
}

export function evaluateLicenseRequest(params: {
  method: string;
  path: string;
  deviceId: string;
  certSerial: string;
  timestamp: string;
  nonce: string;
  signature: string;
  rawBody: string;
  ipAddress: string;
}): { status: number; body: Record<string, unknown> } {
  const start = performance.now();
  const state = getState();
  const nowSec = Math.floor(Date.now() / 1000);
  const reqTs = Number(params.timestamp);

  const reject = (
    status: number,
    threatType: SecurityThreatEvent["threatType"],
    severity: SecurityThreatEvent["severity"],
    errorCode: string,
    message: string
  ) => {
    const latencyMs = Math.max(0.04, Math.round((performance.now() - start) * 100) / 100);
    recordEvent({
      eventId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      deviceId: params.deviceId,
      ipAddress: params.ipAddress,
      threatType,
      severity,
      endpoint: params.path,
      latencyMs,
      message,
      metadata: { errorCode, httpStatus: String(status) },
    });
    return {
      status,
      body: { status: "REJECTED", errorCode, message, latencyMs },
    };
  };

  if (!Number.isFinite(reqTs) || Math.abs(nowSec - reqTs) > 30) {
    return reject(
      401,
      "TIMESTAMP_SKEW",
      "HIGH",
      "TIMESTAMP_OUT_OF_WINDOW",
      "Request timestamp outside allowed ±30s window"
    );
  }

  if (!params.certSerial) {
    return reject(
      401,
      "INVALID_CERT",
      "HIGH",
      "MISSING_X509_CERTIFICATE",
      "X.509 device certificate serial missing"
    );
  }

  if (state.revokedSerials.has(params.certSerial.toUpperCase())) {
    return reject(
      403,
      "REVOKED_CERT",
      "CRITICAL",
      "REVOKED_X509_CERTIFICATE",
      `Certificate serial ${params.certSerial} is revoked in CRL`
    );
  }

  const device = state.devices.get(params.deviceId);
  if (!device || device.status === "REVOKED") {
    return reject(
      403,
      "REVOKED_CERT",
      "CRITICAL",
      "DEVICE_NOT_AUTHORIZED",
      `Device unregistered or revoked: ${params.deviceId}`
    );
  }

  if (device.certSerial.toUpperCase() !== params.certSerial.toUpperCase()) {
    return reject(
      401,
      "INVALID_CERT",
      "CRITICAL",
      "CERT_SERIAL_MISMATCH",
      "Provided X.509 serial does not match registered device"
    );
  }

  const nowMs = Date.now();
  const nonceKey = `${params.deviceId}:${params.nonce}`;
  const existingExp = state.nonces.get(nonceKey);
  if (existingExp && existingExp > nowMs) {
    return reject(
      401,
      "REPLAY_ATTACK",
      "CRITICAL",
      "REPLAY_ATTACK_DETECTED",
      `Duplicate nonce rejected: ${params.nonce}`
    );
  }
  state.nonces.set(nonceKey, nowMs + 60_000);

  const bodyHash = crypto.createHash("sha256").update(params.rawBody, "utf8").digest("hex");
  const canonical = [
    params.method,
    params.path,
    params.timestamp,
    params.nonce,
    params.deviceId,
    bodyHash,
  ].join("\n");

  const key = deriveDeviceKey(params.deviceId);
  if (!verifyHmacConstantTime(key, canonical, params.signature)) {
    return reject(
      401,
      "INVALID_HMAC",
      "CRITICAL",
      "INVALID_HMAC_SIGNATURE",
      "HMAC-SHA256 verification failed"
    );
  }

  let contentId = "apple-originals-4k";
  let drmScheme = "FAIRPLAY_FPS";
  let spcPayload = "";
  try {
    const parsed = JSON.parse(params.rawBody) as {
      contentId?: string;
      drmScheme?: string;
      spcPayload?: string;
    };
    if (parsed.contentId) contentId = parsed.contentId;
    if (parsed.drmScheme) drmScheme = parsed.drmScheme;
    if (parsed.spcPayload) spcPayload = parsed.spcPayload;
  } catch {
    // defaults
  }

  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 900_000).toISOString();
  const contentKey = crypto.randomBytes(32);
  const wrappingKey = deriveDeviceKey(`${params.deviceId}:cek-wrap`);
  const spcDigest = spcPayload
    ? crypto.createHash("sha256").update(spcPayload).digest("hex").slice(0, 16)
    : "default-spc";
  const encryptedCkcPayload = encryptAes256Gcm(
    wrappingKey,
    contentKey,
    `${params.deviceId}|${contentId}|${sessionId}|${spcDigest}`
  );
  const sessionToken = Buffer.from(
    `${sessionId}:${params.deviceId}:${Math.floor(Date.now() / 1000) + 900}`
  ).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(sessionToken).digest("hex");

  state.sessions.unshift({
    sessionId,
    deviceId: params.deviceId,
    contentId,
    drmScheme,
    tokenHash,
    ipAddress: params.ipAddress,
    createdAt: new Date().toISOString(),
    expiresAt,
    status: "ACTIVE",
  });
  if (state.sessions.length > 500) state.sessions.pop();

  const latencyMs = Math.max(0.25, Math.round((performance.now() - start) * 100) / 100);
  recordEvent({
    eventId: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    deviceId: params.deviceId,
    ipAddress: params.ipAddress,
    threatType: "LICENSE_ISSUED",
    severity: "INFO",
    endpoint: params.path,
    latencyMs,
    message: `License granted (${drmScheme}) for ${contentId}`,
    metadata: { sessionId, contentId },
  });

  return {
    status: 200,
    body: {
      status: "GRANTED",
      sessionId,
      drmScheme,
      encryptedCkcPayload,
      sessionToken,
      expiresAt,
      latencyMs,
      playbackPolicy: {
        hdcpEnforcement: "TYPE_1",
        airPlayAllowed: "true",
        offlineRentalSeconds: "0",
        cipherSuite: "AES-256-GCM",
      },
    },
  };
}
