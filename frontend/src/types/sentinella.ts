export type ThreatType =
  | "LICENSE_ISSUED"
  | "REPLAY_ATTACK"
  | "INVALID_HMAC"
  | "REVOKED_CERT"
  | "INVALID_CERT"
  | "RATE_LIMIT"
  | "TIMESTAMP_SKEW"
  | "DEVICE_REGISTERED"
  | "CERT_REVOKED_ACTION";

export type Severity = "INFO" | "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface SecurityThreatEvent {
  eventId: string;
  timestamp: string;
  deviceId: string;
  ipAddress: string;
  threatType: ThreatType;
  severity: Severity;
  endpoint: string;
  latencyMs: number;
  message: string;
  metadata: Record<string, string>;
}

export interface DeviceRecord {
  deviceId: string;
  platform: string;
  modelIdentifier: string;
  certSerial: string;
  certFingerprint: string;
  publicKeyPem: string;
  hmacKeyId: string;
  status: "ACTIVE" | "SUSPENDED" | "REVOKED";
  attestationLevel: "SECURE_ENCLAVE" | "APP_ATTEST" | "FAIRPLAY_HW" | "SOFTWARE";
  registeredAt: string;
  lastSeenAt: string;
}

export interface DrmSessionRecord {
  sessionId: string;
  deviceId: string;
  contentId: string;
  drmScheme: string;
  tokenHash: string;
  ipAddress: string;
  createdAt: string;
  expiresAt: string;
  status: string;
}

export interface DashboardOverview {
  totalRequests: number;
  licensesIssued: number;
  threatsBlocked: number;
  replayAttacksBlocked: number;
  invalidHmacBlocked: number;
  revokedCertBlocked: number;
  rateLimitBlocked: number;
  avgLatencyMs: number;
  p99LatencyMs: number;
  activeDevices: number;
  revokedDevices: number;
  activeSessions: number;
  infraMode: string;
  generatedAt: string;
  recentEvents: SecurityThreatEvent[];
}

export interface TelemetryPoint {
  time: string;
  granted: number;
  blocked: number;
  latencyMs: number;
}

export interface SimulatorResult {
  scenario: string;
  httpStatus: number;
  response: string;
  executedAt?: string;
}
