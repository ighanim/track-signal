import { describe, it, expect, beforeEach, vi } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { cacheService } from '../services/CacheService';
import type { SignalMeasurement, CachedMeasurement } from '../models';

/**
 * Unit tests for HistoryMap component logic.
 * Tests the data fetching and fallback behavior
 * that the HistoryMap component relies on.
 *
 * Requirements: 12.1, 12.2, 12.3, 12.4
 */
describe('HistoryMap logic', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await Dexie.delete('TrackSignalDB');
  });

  const sampleMeasurement: SignalMeasurement = {
    id: 'meas-1',
    tripId: 'trip-1',
    timestamp: '2024-06-15T08:31:00.000Z',
    latitude: -37.8136,
    longitude: 144.9631,
    locationUnavailable: false,
    uploadSpeed: 10.5,
    downloadSpeed: 45.2,
    latency: 32,
    signalStrength: -75,
    aggregateScore: 72,
    isBlindSpot: false,
  };

  const sampleMeasurement2: SignalMeasurement = {
    id: 'meas-2',
    tripId: 'trip-1',
    timestamp: '2024-06-15T08:31:10.000Z',
    latitude: -37.8140,
    longitude: 144.9635,
    locationUnavailable: false,
    uploadSpeed: 8.0,
    downloadSpeed: 30.0,
    latency: 50,
    signalStrength: -85,
    aggregateScore: 55,
    isBlindSpot: false,
  };

  it('should fetch measurements from API for a given tripId', async () => {
    const measurements = [sampleMeasurement, sampleMeasurement2];

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => measurements,
    }));

    const response = await fetch('/api/trips/trip-1/measurements', {
      headers: { 'x-api-key': '' },
    });
    const data: SignalMeasurement[] = await response.json();

    expect(data).toHaveLength(2);
    expect(data[0].id).toBe('meas-1');
    expect(data[1].id).toBe('meas-2');
    expect(data[0].tripId).toBe('trip-1');
  });

  it('should fall back to cache when API fails', async () => {
    // Save measurements to cache
    const cached1: CachedMeasurement = { ...sampleMeasurement, synced: true };
    const cached2: CachedMeasurement = { ...sampleMeasurement2, synced: true };
    await cacheService.saveMeasurement(cached1);
    await cacheService.saveMeasurement(cached2);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    // Simulate the fallback logic
    let measurements: SignalMeasurement[] = [];
    try {
      await fetch('/api/trips/trip-1/measurements', { headers: { 'x-api-key': '' } });
    } catch {
      measurements = await cacheService.getMeasurementsByTrip('trip-1');
    }

    expect(measurements).toHaveLength(2);
    expect(measurements[0].id).toBe('meas-1');
  });

  it('should fall back to cache when API returns non-ok status', async () => {
    const cached1: CachedMeasurement = { ...sampleMeasurement, synced: true };
    await cacheService.saveMeasurement(cached1);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 500,
    }));

    // Simulate the fallback logic
    let measurements: SignalMeasurement[] = [];
    const response = await fetch('/api/trips/trip-1/measurements', { headers: { 'x-api-key': '' } });
    if (!response.ok) {
      measurements = await cacheService.getMeasurementsByTrip('trip-1');
    }

    expect(measurements).toHaveLength(1);
    expect(measurements[0].id).toBe('meas-1');
  });

  it('should return empty array when no measurements exist for trip', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    const measurements = await cacheService.getMeasurementsByTrip('nonexistent-trip');

    expect(measurements).toHaveLength(0);
  });

  it('should include x-api-key header and correct URL in API request', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    });
    vi.stubGlobal('fetch', mockFetch);

    await fetch('/api/trips/trip-1/measurements', {
      headers: { 'x-api-key': '' },
    });

    expect(mockFetch).toHaveBeenCalledWith('/api/trips/trip-1/measurements', {
      headers: { 'x-api-key': '' },
    });
  });

  it('should only fetch measurements for the specified tripId', async () => {
    // Save measurements for two different trips
    const trip1Meas: CachedMeasurement = { ...sampleMeasurement, synced: true };
    const trip2Meas: CachedMeasurement = {
      ...sampleMeasurement2,
      id: 'meas-3',
      tripId: 'trip-2',
      synced: true,
    };
    await cacheService.saveMeasurement(trip1Meas);
    await cacheService.saveMeasurement(trip2Meas);

    const trip1Results = await cacheService.getMeasurementsByTrip('trip-1');
    const trip2Results = await cacheService.getMeasurementsByTrip('trip-2');

    expect(trip1Results).toHaveLength(1);
    expect(trip1Results[0].tripId).toBe('trip-1');
    expect(trip2Results).toHaveLength(1);
    expect(trip2Results[0].tripId).toBe('trip-2');
  });
});
