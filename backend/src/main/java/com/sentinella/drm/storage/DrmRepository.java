package com.sentinella.drm.storage;

import com.sentinella.drm.domain.model.DashboardOverview;
import com.sentinella.drm.domain.model.DeviceRecord;
import com.sentinella.drm.domain.model.DrmSessionRecord;
import com.sentinella.drm.domain.model.SecurityThreatEvent;

import java.util.List;
import java.util.Optional;

public interface DrmRepository {

    void saveDevice(DeviceRecord device);

    Optional<DeviceRecord> findDevice(String deviceId);

    Optional<DeviceRecord> findDeviceByCertSerial(String certSerial);

    List<DeviceRecord> listDevices();

    void updateDeviceStatus(String deviceId, DeviceRecord.DeviceStatus status);

    void saveSession(DrmSessionRecord session);

    List<DrmSessionRecord> listRecentSessions(int limit);

    void recordThreatEvent(SecurityThreatEvent event);

    List<SecurityThreatEvent> listRecentEvents(int limit);

    DashboardOverview buildDashboardOverview(String infraMode);
}
