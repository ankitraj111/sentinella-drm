package com.sentinella.drm.security.filter;

import com.sentinella.drm.config.SentinellaProperties;
import com.sentinella.drm.domain.model.DeviceRecord;
import com.sentinella.drm.domain.model.SecurityThreatEvent;
import com.sentinella.drm.security.crypto.CryptoService;
import com.sentinella.drm.security.crypto.VaultKeyClient;
import com.sentinella.drm.storage.DrmRepository;
import com.sentinella.drm.storage.SecurityStateStore;
import com.sentinella.drm.telemetry.ThreatTelemetryService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.security.cert.X509Certificate;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * 5-Stage Low-Latency DRM Security Filter protecting /api/v1/drm/**:
 * 1. Redis Token Bucket Rate Limiter
 * 2. Timestamp Skew Guard (±30s)
 * 3. X.509 Certificate & CRL Revocation Check
 * 4. One-Time Nonce Replay Lock (SET NX)
 * 5. Constant-Time HMAC-SHA256 Signature Verification
 */
@Component
public class SentinellaDrmFilter extends OncePerRequestFilter {

    public static final String ATTR_START_NANOS = "sentinella.startNanos";
    public static final String ATTR_DEVICE_ID = "sentinella.deviceId";

    private final SentinellaProperties properties;
    private final SecurityStateStore stateStore;
    private final DrmRepository drmRepository;
    private final CryptoService cryptoService;
    private final VaultKeyClient vaultKeyClient;
    private final ThreatTelemetryService telemetryService;

    public SentinellaDrmFilter(
            SentinellaProperties properties,
            SecurityStateStore stateStore,
            DrmRepository drmRepository,
            CryptoService cryptoService,
            VaultKeyClient vaultKeyClient,
            ThreatTelemetryService telemetryService
    ) {
        this.properties = properties;
        this.stateStore = stateStore;
        this.drmRepository = drmRepository;
        this.cryptoService = cryptoService;
        this.vaultKeyClient = vaultKeyClient;
        this.telemetryService = telemetryService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path == null || !path.startsWith("/api/v1/drm/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest rawRequest,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        long startNanos = System.nanoTime();
        CachedBodyHttpServletRequest request = new CachedBodyHttpServletRequest(rawRequest);
        request.setAttribute(ATTR_START_NANOS, startNanos);

        String deviceId = headerOrDefault(request, "X-Device-Id", "unknown");
        String ipAddress = resolveClientIp(request);
        String endpoint = request.getRequestURI();

        // Stage 1: Redis Lua Token Bucket Rate Limit (cheapest check first)
        SecurityStateStore.RateLimitDecision rl = stateStore.consumeTokenBucket(
                "dev:" + deviceId + ":" + ipAddress,
                properties.security().rateLimitCapacity(),
                properties.security().rateLimitRefillPerSec()
        );
        if (!rl.allowed()) {
            response.setHeader("Retry-After", String.valueOf(Math.max(1, rl.retryAfterMs() / 1000)));
            reject(response, HttpStatus.TOO_MANY_REQUESTS, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.RATE_LIMIT, SecurityThreatEvent.Severity.HIGH,
                    "RATE_LIMIT_EXCEEDED", "Token bucket exhausted for device/IP");
            return;
        }

        // Stage 2: Timestamp Window Guard (±30s)
        String tsHeader = request.getHeader("X-Timestamp");
        long requestEpochSec;
        try {
            requestEpochSec = Long.parseLong(tsHeader);
        } catch (Exception e) {
            reject(response, HttpStatus.UNAUTHORIZED, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.TIMESTAMP_SKEW, SecurityThreatEvent.Severity.MEDIUM,
                    "MISSING_OR_INVALID_TIMESTAMP", "X-Timestamp epoch seconds required");
            return;
        }
        long nowEpochSec = Instant.now().getEpochSecond();
        if (Math.abs(nowEpochSec - requestEpochSec) > properties.security().timestampSkewSeconds()) {
            reject(response, HttpStatus.UNAUTHORIZED, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.TIMESTAMP_SKEW, SecurityThreatEvent.Severity.HIGH,
                    "TIMESTAMP_OUT_OF_WINDOW", "Request timestamp outside allowed ±" + properties.security().timestampSkewSeconds() + "s window");
            return;
        }

        // Stage 3: X.509 Certificate & CRL Revocation Validation
        String certSerial = extractCertSerial(request);
        if (certSerial == null || certSerial.isBlank()) {
            reject(response, HttpStatus.UNAUTHORIZED, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.INVALID_CERT, SecurityThreatEvent.Severity.HIGH,
                    "MISSING_X509_CERTIFICATE", "X.509 device certificate or Envoy mTLS serial missing");
            return;
        }
        if (stateStore.isCertRevoked(certSerial)) {
            reject(response, HttpStatus.FORBIDDEN, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.REVOKED_CERT, SecurityThreatEvent.Severity.CRITICAL,
                    "REVOKED_X509_CERTIFICATE", "Certificate serial " + certSerial + " is revoked in CRL");
            return;
        }

        Optional<DeviceRecord> deviceOpt = drmRepository.findDevice(deviceId);
        if (deviceOpt.isEmpty() || deviceOpt.get().status() == DeviceRecord.DeviceStatus.REVOKED) {
            reject(response, HttpStatus.FORBIDDEN, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.REVOKED_CERT, SecurityThreatEvent.Severity.CRITICAL,
                    "DEVICE_NOT_AUTHORIZED", "Device unregistered or revoked: " + deviceId);
            return;
        }
        DeviceRecord device = deviceOpt.get();
        if (!certSerial.equalsIgnoreCase(device.certSerial())) {
            reject(response, HttpStatus.UNAUTHORIZED, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.INVALID_CERT, SecurityThreatEvent.Severity.CRITICAL,
                    "CERT_SERIAL_MISMATCH", "Provided X.509 serial does not match registered device");
            return;
        }

        // Stage 4: Atomic One-Time Nonce Lock (Replay Attack Prevention)
        String nonce = request.getHeader("X-Nonce");
        if (nonce == null || nonce.length() < 8) {
            reject(response, HttpStatus.UNAUTHORIZED, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.REPLAY_ATTACK, SecurityThreatEvent.Severity.MEDIUM,
                    "INVALID_NONCE", "X-Nonce header (>= 8 chars) required");
            return;
        }
        long nonceTtlMs = properties.security().nonceTtlSeconds() * 1000L;
        if (!stateStore.acquireNonceLock(deviceId, nonce, nonceTtlMs)) {
            reject(response, HttpStatus.UNAUTHORIZED, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.REPLAY_ATTACK, SecurityThreatEvent.Severity.CRITICAL,
                    "REPLAY_ATTACK_DETECTED", "Duplicate nonce rejected: " + nonce);
            return;
        }

        // Stage 5: Constant-Time HMAC-SHA256 Verification
        String providedSignature = request.getHeader("X-Signature");
        String bodyHash = cryptoService.sha256Hex(request.getBodyAsString());
        String canonical = String.join("\n",
                request.getMethod(),
                endpoint,
                tsHeader,
                nonce,
                deviceId,
                bodyHash
        );
        byte[] deviceHmacKey = cryptoService.deriveDeviceHmacKey(deviceId, vaultKeyClient.getMasterHmacSeed());
        if (!cryptoService.verifyHmacConstantTime(deviceHmacKey, canonical, providedSignature)) {
            reject(response, HttpStatus.UNAUTHORIZED, deviceId, ipAddress, endpoint, startNanos,
                    SecurityThreatEvent.ThreatType.INVALID_HMAC, SecurityThreatEvent.Severity.CRITICAL,
                    "INVALID_HMAC_SIGNATURE", "HMAC-SHA256 verification failed");
            return;
        }

        request.setAttribute(ATTR_DEVICE_ID, deviceId);
        filterChain.doFilter(request, response);
    }

    private String extractCertSerial(HttpServletRequest request) {
        Object certAttr = request.getAttribute("jakarta.servlet.request.X509Certificate");
        if (certAttr instanceof X509Certificate[] certs && certs.length > 0) {
            if (!cryptoService.verifyCertificateAgainstRootCa(certs[0])) {
                return null;
            }
            return certs[0].getSerialNumber().toString(16).toUpperCase();
        }
        String pemHeader = request.getHeader("X-Client-Cert-Pem");
        if (pemHeader != null && !pemHeader.isBlank()) {
            try {
                X509Certificate cert = cryptoService.parsePemCertificate(pemHeader.replace("\\n", "\n"));
                if (!cryptoService.verifyCertificateAgainstRootCa(cert)) {
                    return null;
                }
                return cert.getSerialNumber().toString(16).toUpperCase();
            } catch (Exception e) {
                return null;
            }
        }
        return request.getHeader("X-Client-Cert-Serial");
    }

    private void reject(
            HttpServletResponse response,
            HttpStatus status,
            String deviceId,
            String ipAddress,
            String endpoint,
            long startNanos,
            SecurityThreatEvent.ThreatType threatType,
            SecurityThreatEvent.Severity severity,
            String errorCode,
            String message
    ) throws IOException {
        double latencyMs = Math.round(((System.nanoTime() - startNanos) / 1_000_000.0) * 100.0) / 100.0;
        telemetryService.emit(new SecurityThreatEvent(
                UUID.randomUUID().toString(),
                Instant.now(),
                deviceId,
                ipAddress,
                threatType,
                severity,
                endpoint,
                latencyMs,
                message,
                Map.of("errorCode", errorCode, "httpStatus", String.valueOf(status.value()))
        ));

        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write(
                "{\"status\":\"REJECTED\",\"errorCode\":\"" + errorCode + "\",\"message\":\"" + message.replace("\"", "'") + "\",\"latencyMs\":" + latencyMs + "}"
        );
    }

    private static String headerOrDefault(HttpServletRequest req, String name, String fallback) {
        String v = req.getHeader(name);
        return (v == null || v.isBlank()) ? fallback : v;
    }

    private static String resolveClientIp(HttpServletRequest req) {
        String xff = req.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        return req.getRemoteAddr();
    }
}
