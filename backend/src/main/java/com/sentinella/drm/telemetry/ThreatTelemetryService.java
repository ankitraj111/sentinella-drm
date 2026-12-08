package com.sentinella.drm.telemetry;

import com.sentinella.drm.domain.model.SecurityThreatEvent;
import com.sentinella.drm.storage.DrmRepository;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Persists security events, records Micrometer/Prometheus metrics, forwards to Kafka in distributed mode,
 * and pushes real-time updates to WebSocket STOMP (/topic/threats) and SSE subscribers.
 */
@Service
public class ThreatTelemetryService {

    private static final String KAFKA_TOPIC = "sentinella.security.events";

    private final DrmRepository drmRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final ObjectProvider<KafkaTemplate<String, String>> kafkaTemplateProvider;
    private final ObjectMapper objectMapper;
    private final MeterRegistry meterRegistry;
    private final List<SseEmitter> sseEmitters = new CopyOnWriteArrayList<>();

    public ThreatTelemetryService(
            DrmRepository drmRepository,
            SimpMessagingTemplate messagingTemplate,
            ObjectProvider<KafkaTemplate<String, String>> kafkaTemplateProvider,
            ObjectMapper objectMapper,
            MeterRegistry meterRegistry
    ) {
        this.drmRepository = drmRepository;
        this.messagingTemplate = messagingTemplate;
        this.kafkaTemplateProvider = kafkaTemplateProvider;
        this.objectMapper = objectMapper;
        this.meterRegistry = meterRegistry;
    }

    public void emit(SecurityThreatEvent event) {
        drmRepository.recordThreatEvent(event);
        recordMetrics(event);

        try {
            messagingTemplate.convertAndSend("/topic/threats", event);
        } catch (Exception ignored) {
        }

        KafkaTemplate<String, String> kafkaTemplate = kafkaTemplateProvider.getIfAvailable();
        if (kafkaTemplate != null) {
            try {
                kafkaTemplate.send(KAFKA_TOPIC, event.deviceId(), objectMapper.writeValueAsString(event));
            } catch (Exception ignored) {
            }
        }

        for (SseEmitter emitter : sseEmitters) {
            try {
                emitter.send(SseEmitter.event().name("threat").data(event));
            } catch (IOException ex) {
                sseEmitters.remove(emitter);
            }
        }
    }

    private void recordMetrics(SecurityThreatEvent event) {
        meterRegistry.timer("sentinella.filter.latency", "type", event.threatType().name())
                .record(Duration.ofNanos((long) (event.latencyMs() * 1_000_000L)));

        if (event.threatType() == SecurityThreatEvent.ThreatType.LICENSE_ISSUED) {
            meterRegistry.counter("sentinella.licenses.granted").increment();
        } else if (event.threatType() != SecurityThreatEvent.ThreatType.DEVICE_REGISTERED
                && event.threatType() != SecurityThreatEvent.ThreatType.CERT_REVOKED_ACTION) {
            meterRegistry.counter("sentinella.threats.blocked", "threatType", event.threatType().name()).increment();
        }
    }

    public SseEmitter registerSseSubscriber() {
        SseEmitter emitter = new SseEmitter(0L);
        sseEmitters.add(emitter);
        emitter.onCompletion(() -> sseEmitters.remove(emitter));
        emitter.onTimeout(() -> sseEmitters.remove(emitter));
        emitter.onError(e -> sseEmitters.remove(emitter));
        return emitter;
    }
}
