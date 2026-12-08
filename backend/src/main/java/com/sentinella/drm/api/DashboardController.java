package com.sentinella.drm.api;

import com.sentinella.drm.config.SentinellaProperties;
import com.sentinella.drm.domain.model.DashboardOverview;
import com.sentinella.drm.domain.model.DeviceRecord;
import com.sentinella.drm.domain.model.DrmSessionRecord;
import com.sentinella.drm.domain.model.SecurityThreatEvent;
import com.sentinella.drm.security.crypto.CryptoService;
import com.sentinella.drm.security.crypto.VaultKeyClient;
import com.sentinella.drm.storage.DrmRepository;
import com.sentinella.drm.storage.SecurityStateStore;
import com.sentinella.drm.telemetry.ThreatTelemetryService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class DashboardController {

    private final SentinellaProperties properties;
    private final DrmRepository drmRepository;
    private final SecurityStateStore stateStore;
    private final CryptoService cryptoService;
    private final VaultKeyClient vaultKeyClient;
    private final ThreatTelemetryService telemetryService;
    private final HttpClient httpClient = HttpClient.newHttpClient();

    public DashboardController(
            SentinellaProperties properties,
            DrmRepository drmRepository,
            SecurityStateStore stateStore,
            CryptoService cryptoService,
            VaultKeyClient vaultKeyClient,
            ThreatTelemetryService telemetryService
    ) {
        this.properties = properties;
        this.drmRepository = drmRepository;
        this.stateStore = stateStore;
        this.cryptoService = cryptoService;
        this.vaultKeyClient = vaultKeyClient;
        this.telemetryService = telemetryService;
    }

    @GetMapping("/dashboard/overview")
    public DashboardOverview getOverview() {
        return drmRepository.buildDashboardOverview(properties.infra().mode());
    }

    @GetMapping("/dashboard/sessions")
    public List<DrmSessionRecord> getRecentSessions() {
        return drmRepository.listRecentSessions(25);
    }

    @GetMapping("/devices")
    public List<DeviceRecord> listDevices() {
        return drmRepository.listDevices();
    }

    @PostMapping("/devices/enroll")
    public ResponseEntity<Map<String, Object>> enrollDevice(
            @RequestBody EnrollDeviceRequest req,
            Authentication authentication
    ) {
        String deviceId = (req.deviceId() == null || req.deviceId().isBlank())
                ? "apple-device-" + UUID.randomUUID().toString().substring(0, 6)
                : req.deviceId().trim();
        String platform = (req.platform() == null || req.platform().isBlank()) ? "IOS" : req.platform().toUpperCase();
        String model = (req.modelIdentifier() == null || req.modelIdentifier().isBlank()) ? "iPhone17,2" : req.modelIdentifier().trim();
        DeviceRecord.AttestationLevel attestation;
        try {
            attestation = req.attestationLevel() == null
                    ? DeviceRecord.AttestationLevel.SECURE_ENCLAVE
                    : DeviceRecord.AttestationLevel.valueOf(req.attestationLevel().toUpperCase());
        } catch (IllegalArgumentException ex) {
            attestation = DeviceRecord.AttestationLevel.SECURE_ENCLAVE;
        }

        CryptoService.IssuedDeviceCertificate cert = cryptoService.issueDeviceCertificate(deviceId, model);
        Instant now = Instant.now();
        DeviceRecord record = new DeviceRecord(
                deviceId,
                platform,
                model,
                cert.serialHex(),
                cert.sha256Fingerprint(),
                cert.publicKeyPem(),
                "vault:transit/sentinella-device-kek",
                DeviceRecord.DeviceStatus.ACTIVE,
                attestation,
                now,
                now
        );
        drmRepository.saveDevice(record);

        String operator = authentication != null ? authentication.getName() : "system";
        telemetryService.emit(new SecurityThreatEvent(
                UUID.randomUUID().toString(),
                now,
                deviceId,
                "127.0.0.1",
                SecurityThreatEvent.ThreatType.DEVICE_REGISTERED,
                SecurityThreatEvent.Severity.INFO,
                "/api/v1/devices/enroll",
                1.2,
                "Enrolled " + model + " (" + attestation + ") with X.509 serial " + cert.serialHex(),
                Map.of("operator", operator, "certSerial", cert.serialHex(), "platform", platform)
        ));

        return ResponseEntity.ok(Map.of(
                "device", record,
                "certificatePem", cert.certificatePem()
        ));
    }

    @PostMapping("/devices/{deviceId}/revoke")
    public ResponseEntity<DeviceRecord> revokeDevice(
            @PathVariable String deviceId,
            Authentication authentication
    ) {
        String operator = authentication != null ? authentication.getName() : "system";
        return drmRepository.findDevice(deviceId).map(device -> {
            drmRepository.updateDeviceStatus(deviceId, DeviceRecord.DeviceStatus.REVOKED);
            stateStore.revokeCertSerial(device.certSerial());
            telemetryService.emit(new SecurityThreatEvent(
                    UUID.randomUUID().toString(), Instant.now(), deviceId, "127.0.0.1",
                    SecurityThreatEvent.ThreatType.CERT_REVOKED_ACTION,
                    SecurityThreatEvent.Severity.HIGH,
                    "/api/v1/devices/" + deviceId + "/revoke", 0.5,
                    "X.509 certificate " + device.certSerial() + " added to Redis CRL by " + operator,
                    Map.of("certSerial", device.certSerial(), "operator", operator)
            ));
            return ResponseEntity.ok(drmRepository.findDevice(deviceId).orElseThrow());
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/devices/{deviceId}/restore")
    public ResponseEntity<DeviceRecord> restoreDevice(
            @PathVariable String deviceId,
            Authentication authentication
    ) {
        String operator = authentication != null ? authentication.getName() : "system";
        return drmRepository.findDevice(deviceId).map(device -> {
            drmRepository.updateDeviceStatus(deviceId, DeviceRecord.DeviceStatus.ACTIVE);
            stateStore.restoreCertSerial(device.certSerial());
            telemetryService.emit(new SecurityThreatEvent(
                    UUID.randomUUID().toString(), Instant.now(), deviceId, "127.0.0.1",
                    SecurityThreatEvent.ThreatType.DEVICE_REGISTERED,
                    SecurityThreatEvent.Severity.INFO,
                    "/api/v1/devices/" + deviceId + "/restore", 0.4,
                    "X.509 certificate " + device.certSerial() + " restored from Redis CRL by " + operator,
                    Map.of("certSerial", device.certSerial(), "operator", operator)
            ));
            return ResponseEntity.ok(drmRepository.findDevice(deviceId).orElseThrow());
        }).orElse(ResponseEntity.notFound().build());
    }

    @GetMapping(value = "/stream/threats", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamThreats() {
        return telemetryService.registerSseSubscriber();
    }

    /**
     * Executes a real request through the local Sentinella 5-stage filter chain so the dashboard
     * can benchmark valid FairPlay license issuance as well as Replay, HMAC, Skew, and CRL blocks.
     */
    @PostMapping("/simulator/dispatch")
    public ResponseEntity<Map<String, Object>> simulateScenario(
            @RequestBody SimulatorRequest sim,
            HttpServletRequest servletRequest
    ) {
        String deviceId = (sim.deviceId() == null || sim.deviceId().isBlank()) ? "iphone-17-pro-001" : sim.deviceId();
        DeviceRecord device = drmRepository.findDevice(deviceId).orElse(null);
        String serial = device != null ? device.certSerial() : "UNKNOWN-SERIAL";
        String scenario = sim.scenario() == null ? "VALID_FAIRPLAY" : sim.scenario().toUpperCase();

        String payload = "{\"contentId\":\"apple-vision-spatial-demo\",\"drmScheme\":\"FAIRPLAY_FPS\",\"spcPayload\":\"U1BDLVBBWUxPQUQtMjAyNg==\"}";
        String timestamp = String.valueOf(
                "TIMESTAMP_SKEW".equals(scenario)
                        ? Instant.now().minusSeconds(120).getEpochSecond()
                        : Instant.now().getEpochSecond()
        );
        String nonce = "REPLAY_ATTACK".equals(scenario)
                ? "fixed-replay-nonce-0001"
                : UUID.randomUUID().toString();

        byte[] key = cryptoService.deriveDeviceHmacKey(deviceId, vaultKeyClient.getMasterHmacSeed());
        String canonical = String.join("\n", "POST", "/api/v1/drm/license", timestamp, nonce, deviceId, cryptoService.sha256Hex(payload));
        String signature = "INVALID_HMAC".equals(scenario)
                ? "deadbeef0000111122223333444455556666777788889999aaaabbbbccccdddd"
                : cryptoService.computeHmacSha256Hex(key, canonical);

        String targetUrl = "http://127.0.0.1:" + servletRequest.getLocalPort() + "/api/v1/drm/license";
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(targetUrl))
                .header("Content-Type", MediaType.APPLICATION_JSON_VALUE)
                .header("X-Device-Id", deviceId)
                .header("X-Client-Cert-Serial", "INVALID_CERT".equals(scenario) ? "0000BAD0000" : serial)
                .header("X-Timestamp", timestamp)
                .header("X-Nonce", nonce)
                .header("X-Signature", signature)
                .POST(HttpRequest.BodyPublishers.ofString(payload))
                .build();

        try {
            if ("REPLAY_ATTACK".equals(scenario)) {
                // First call locks the nonce; second call triggers REPLAY_ATTACK_DETECTED
                httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            }
            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            return ResponseEntity.ok(Map.of(
                    "scenario", scenario,
                    "httpStatus", res.statusCode(),
                    "response", res.body() != null ? res.body() : ""
            ));
        } catch (Exception ex) {
            return ResponseEntity.ok(Map.of(
                    "scenario", scenario,
                    "httpStatus", 500,
                    "response", "{\"error\":\"" + ex.getMessage() + "\"}"
            ));
        }
    }

    public record SimulatorRequest(String scenario, String deviceId) {}

    public record EnrollDeviceRequest(
            String deviceId,
            String platform,
            String modelIdentifier,
            String attestationLevel
    ) {}
}
