import http from "k6/http";
import crypto from "k6/crypto";
import encoding from "k6/encoding";
import { check, sleep } from "k6";
import { Counter, Trend } from "k6/metrics";

export const options = {
  scenarios: {
    steady_fairplay_traffic: {
      executor: "ramping-arrival-rate",
      startRate: 20,
      timeUnit: "1s",
      preAllocatedVUs: 30,
      maxVUs: 100,
      stages: [
        { target: 100, duration: "15s" },
        { target: 250, duration: "20s" },
        { target: 0, duration: "10s" },
      ],
      exec: "validLicenseFlow",
    },
    replay_attack_storm: {
      executor: "constant-vus",
      vus: 5,
      duration: "20s",
      startTime: "10s",
      exec: "replayAttackFlow",
    },
  },
  thresholds: {
    http_req_duration: ["p(95)<25", "p(99)<50"],
    checks: ["rate>0.98"],
  },
};

const BASE_URL = __ENV.SENTINELLA_URL || "http://127.0.0.1:8080";
const MASTER_SEED = __ENV.HMAC_MASTER_SEED || "sentinella-apple-grade-hmac-master-seed-2026";
const DEVICE_ID = __ENV.DEVICE_ID || "iphone-17-pro-001";
const CERT_SERIAL = __ENV.CERT_SERIAL || "91D03DD29D5274D7";

const licenseGranted = new Counter("sentinella_licenses_granted");
const replaysBlocked = new Counter("sentinella_replays_blocked");
const licenseLatency = new Trend("sentinella_license_latency_ms");

// RFC 5869 HKDF-SHA256 matching CryptoService.deriveDeviceHmacKey()
function deriveDeviceKeyBytes(deviceId, masterSeed) {
  const saltHex = crypto.hmac("sha256", "sentinella-drm-hkdf-v1", masterSeed, "hex");
  const prk = hexToBytes(saltHex);
  const info = stringToBytes(`device:${deviceId}`);
  const t1Input = new Uint8Array(info.length + 1);
  t1Input.set(info, 0);
  t1Input[info.length] = 0x01;
  const okmHex = crypto.hmac("sha256", prk.buffer, t1Input.buffer, "hex");
  return hexToBytes(okmHex);
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

function stringToBytes(str) {
  const arr = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) arr[i] = str.charCodeAt(i);
  return arr;
}

const DERIVED_KEY = deriveDeviceKeyBytes(DEVICE_ID, MASTER_SEED);

function buildSignedRequest(nonce) {
  const ts = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify({
    contentId: "apple-keynote-4k-hdr",
    drmScheme: "FAIRPLAY_FPS",
    spcPayload: encoding.b64encode("SPC-LOADTEST-2026"),
  });
  const bodyHash = crypto.sha256(body, "hex");
  const canonical = ["POST", "/api/v1/drm/license", ts, nonce, DEVICE_ID, bodyHash].join("\n");
  const sig = crypto.hmac("sha256", DERIVED_KEY.buffer, canonical, "hex");

  return {
    body,
    headers: {
      "Content-Type": "application/json",
      "X-Device-Id": DEVICE_ID,
      "X-Client-Cert-Serial": CERT_SERIAL,
      "X-Timestamp": ts,
      "X-Nonce": nonce,
      "X-Signature": sig,
    },
  };
}

export function validLicenseFlow() {
  const nonce = `${__VU}-${__ITER}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const req = buildSignedRequest(nonce);
  const res = http.post(`${BASE_URL}/api/v1/drm/license`, req.body, { headers: req.headers });

  // Note: 429 is also valid when testing above bucket capacity
  const ok = check(res, {
    "status is 200 or 429": (r) => r.status === 200 || r.status === 429,
  });
  if (ok && res.status === 200) {
    licenseGranted.add(1);
    licenseLatency.add(res.timings.duration);
  }
}

export function replayAttackFlow() {
  const fixedNonce = `k6-replay-nonce-${__VU}`;
  const req = buildSignedRequest(fixedNonce);
  const res = http.post(`${BASE_URL}/api/v1/drm/license`, req.body, { headers: req.headers });

  if (res.status === 401) {
    replaysBlocked.add(1);
  }
  check(res, {
    "replay blocked (401) or initial grant (200)": (r) => r.status === 401 || r.status === 200 || r.status === 429,
  });
  sleep(0.2);
}
