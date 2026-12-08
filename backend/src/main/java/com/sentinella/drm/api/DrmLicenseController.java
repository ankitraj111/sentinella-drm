package com.sentinella.drm.api;

import com.sentinella.drm.domain.license.FairPlayKsmService;
import com.sentinella.drm.domain.model.DrmSessionRecord;
import com.sentinella.drm.domain.model.SecurityThreatEvent;
import com.sentinella.drm.security.filter.SentinellaDrmFilter;
import com.sentinella.drm.storage.DrmRepository;
import com.sentinella.drm.storage.SecurityStateStore;
import com.sentinella.drm.telemetry.ThreatTelemetryService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/drm")
public class DrmLicenseController {

    private final FairPlayKsmService fairPlayKsmService;
    private final DrmRepository drmRepository;
    private final SecurityStateStore stateStore;
    private final ThreatTelemetryService telemetryService;

    public DrmLicenseController(
            FairPlayKsmService fairPlayKsmService,
            DrmRepository drmRepository,
            SecurityStateStore stateStore,
            ThreatTelemetryService telemetryService
    ) {
        this.fairPlayKsmService = fairPlayKsmService;
        this.drmRepository = drmRepository;
        this.stateStore = stateStore;
        this.telemetryService = telemetryService;
    }

    @PostMapping("/license")
    public ResponseEntity<LicenseResponse> issueLicense(
            @RequestBody LicenseRequest body,
            HttpServletRequest request
    ) {
        String deviceId = (String) request.getAttribute(SentinellaDrmFilter.ATTR_DEVICE_ID);
        long startNanos = (long) request.getAttribute(SentinellaDrmFilter.ATTR_START_NANOS);
        String contentId = (body.contentId() == null || body.contentId().isBlank()) ? "apple-originals-4k" : body.contentId();

        FairPlayKsmService.LicenseGrant grant = fairPlayKsmService.issueLicense(
                deviceId,
                contentId,
                body.drmScheme(),
                body.spcPayload()
        );

        Instant now = Instant.now();
        String ipAddress = request.getRemoteAddr();
        drmRepository.saveSession(new DrmSessionRecord(
                grant.sessionId(),
                deviceId,
                contentId,
                grant.drmScheme(),
                grant.tokenHash(),
                ipAddress,
                now,
                grant.expiresAt(),
                "ACTIVE"
        ));

        stateStore.cacheSessionToken(
                grant.tokenHash(),
                "{\"sessionId\":\"" + grant.sessionId() + "\",\"deviceId\":\"" + deviceId + "\",\"contentId\":\"" + contentId + "\"}",
                900
        );

        double latencyMs = Math.round(((System.nanoTime() - startNanos) / 1_000_000.0) * 100.0) / 100.0;
        telemetryService.emit(new SecurityThreatEvent(
                UUID.randomUUID().toString(),
                now,
                deviceId,
                ipAddress,
                SecurityThreatEvent.ThreatType.LICENSE_ISSUED,
                SecurityThreatEvent.Severity.INFO,
                "/api/v1/drm/license",
                latencyMs,
                "License granted (" + grant.drmScheme() + ") for " + contentId,
                Map.of("sessionId", grant.sessionId().toString(), "contentId", contentId)
        ));

        return ResponseEntity.ok(new LicenseResponse(
                "GRANTED",
                grant.sessionId().toString(),
                grant.drmScheme(),
                grant.encryptedCkcPayload(),
                grant.sessionToken(),
                grant.expiresAt(),
                latencyMs,
                grant.playbackPolicy()
        ));
    }

    public record LicenseRequest(String contentId, String drmScheme, String spcPayload) {}

    public record LicenseResponse(
            String status,
            String sessionId,
            String drmScheme,
            String encryptedCkcPayload,
            String sessionToken,
            Instant expiresAt,
            double latencyMs,
            Map<String, String> playbackPolicy
    ) {}
}
