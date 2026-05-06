import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { MeasurementService } from './MeasurementService';
import { cacheService } from './CacheService';

describe('MeasurementService', () => {
  let service: MeasurementService;

  beforeEach(() => {
    service = new MeasurementService();
    vi.restoreAllMocks();
  });

  it('captures a measurement with GPS coordinates when geolocation succeeds', async () => {
    // Mock geolocation
    const mockPosition = {
      coords: { latitude: -37.8136, longitude: 144.9631 },
    };
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: {
        getCurrentPosition: (success: (pos: unknown) => void) => {
          success(mockPosition);
        },
      },
      onLine: true,
    });

    const measurement = await service.captureMeasurement('trip-123');

    expect(measurement.tripId).toBe('trip-123');
    expect(measurement.latitude).toBe(-37.8136);
    expect(measurement.longitude).toBe(144.9631);
    expect(measurement.locationUnavailable).toBe(false);
    expect(measurement.id).toBeDefined();
    expect(measurement.timestamp).toBeDefined();
    expect(measurement.synced).toBe(false);
  });

  it('sets locationUnavailable when geolocation fails', async () => {
    // Mock geolocation failure
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: {
        getCurrentPosition: (_success: unknown, error: (err: unknown) => void) => {
          error(new Error('Permission denied'));
        },
      },
      onLine: true,
    });

    const measurement = await service.captureMeasurement('trip-456');

    expect(measurement.latitude).toBeNull();
    expect(measurement.longitude).toBeNull();
    expect(measurement.locationUnavailable).toBe(true);
  });

  it('sets locationUnavailable when geolocation API is not available', async () => {
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: undefined,
      onLine: true,
    });

    const measurement = await service.captureMeasurement('trip-789');

    expect(measurement.latitude).toBeNull();
    expect(measurement.longitude).toBeNull();
    expect(measurement.locationUnavailable).toBe(true);
  });

  it('sets isBlindSpot to true when signal strength is 0', async () => {
    // Simulate offline with no signal
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: (pos: unknown) => void) => {
          success({ coords: { latitude: -37.0, longitude: 145.0 } });
        },
      },
      onLine: false,
    });

    const measurement = await service.captureMeasurement('trip-blind');

    expect(measurement.signalStrength).toBe(0);
    expect(measurement.isBlindSpot).toBe(true);
  });

  it('sets isBlindSpot to false when signal strength is non-zero', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: (pos: unknown) => void) => {
          success({ coords: { latitude: -37.0, longitude: 145.0 } });
        },
      },
      onLine: true,
      connection: undefined,
    });

    const measurement = await service.captureMeasurement('trip-signal');

    // When online with no connection API, signalStrength defaults to -85
    expect(measurement.signalStrength).toBe(-85);
    expect(measurement.isBlindSpot).toBe(false);
  });

  it('computes aggregate score between 0 and 100', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: (pos: unknown) => void) => {
          success({ coords: { latitude: -37.0, longitude: 145.0 } });
        },
      },
      onLine: true,
      connection: { downlink: 50, rtt: 30, effectiveType: '4g' },
    });

    const measurement = await service.captureMeasurement('trip-score');

    expect(measurement.aggregateScore).toBeGreaterThanOrEqual(0);
    expect(measurement.aggregateScore).toBeLessThanOrEqual(100);
    expect(Number.isInteger(measurement.aggregateScore)).toBe(true);
  });

  it('saves measurement to CacheService with synced: false', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: (pos: unknown) => void) => {
          success({ coords: { latitude: -37.0, longitude: 145.0 } });
        },
      },
      onLine: true,
    });

    const saveSpy = vi.spyOn(cacheService, 'saveMeasurement');

    const measurement = await service.captureMeasurement('trip-cache');

    expect(saveSpy).toHaveBeenCalledWith(measurement);
    expect(measurement.synced).toBe(false);
  });

  it('uses Network Information API values when available', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: (pos: unknown) => void) => {
          success({ coords: { latitude: -37.0, longitude: 145.0 } });
        },
      },
      onLine: true,
      connection: { downlink: 25, rtt: 50, effectiveType: '4g' },
    });

    const measurement = await service.captureMeasurement('trip-network');

    expect(measurement.downloadSpeed).toBe(25);
    expect(measurement.latency).toBe(50);
    expect(measurement.uploadSpeed).toBe(10); // 25 * 0.4
    expect(measurement.signalStrength).toBe(-70); // 4g mapping
  });

  it('generates a valid UUID for measurement id', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: (pos: unknown) => void) => {
          success({ coords: { latitude: -37.0, longitude: 145.0 } });
        },
      },
      onLine: true,
    });

    const measurement = await service.captureMeasurement('trip-uuid');

    // UUID v4 format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    expect(measurement.id).toMatch(uuidRegex);
  });

  it('generates ISO 8601 timestamp', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (success: (pos: unknown) => void) => {
          success({ coords: { latitude: -37.0, longitude: 145.0 } });
        },
      },
      onLine: true,
    });

    const measurement = await service.captureMeasurement('trip-time');

    // Verify it's a valid ISO date
    const parsed = new Date(measurement.timestamp);
    expect(parsed.toISOString()).toBe(measurement.timestamp);
  });
});
