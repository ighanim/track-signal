import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { CacheService } from './CacheService';
import type { CachedMeasurement, Trip, Preferences } from '../models';

describe('CacheService', () => {
  let service: CacheService;

  beforeEach(async () => {
    await Dexie.delete('TrackSignalDB');
    service = new CacheService();
  });

  const makeMeasurement = (overrides: Partial<CachedMeasurement> = {}): CachedMeasurement => ({
    id: 'meas-1',
    tripId: 'trip-1',
    timestamp: '2024-01-01T10:00:00.000Z',
    latitude: -37.8136,
    longitude: 144.9631,
    locationUnavailable: false,
    uploadSpeed: 10,
    downloadSpeed: 50,
    latency: 30,
    signalStrength: -75,
    aggregateScore: 72,
    isBlindSpot: false,
    synced: false,
    ...overrides,
  });

  const makeTrip = (overrides: Partial<Trip> = {}): Trip => ({
    id: 'trip-1',
    state: 'VIC',
    trainLine: 'Frankston',
    carrier: 'Telstra',
    startTime: '2024-01-01T09:00:00.000Z',
    endTime: null,
    status: 'active',
    ...overrides,
  });

  describe('saveMeasurement / getMeasurementsByTrip', () => {
    it('saves and retrieves measurements by trip', async () => {
      const m1 = makeMeasurement({ id: 'meas-1', timestamp: '2024-01-01T10:00:00.000Z' });
      const m2 = makeMeasurement({ id: 'meas-2', timestamp: '2024-01-01T10:00:10.000Z' });
      const m3 = makeMeasurement({ id: 'meas-3', tripId: 'trip-2', timestamp: '2024-01-01T10:00:05.000Z' });

      await service.saveMeasurement(m1);
      await service.saveMeasurement(m2);
      await service.saveMeasurement(m3);

      const results = await service.getMeasurementsByTrip('trip-1');
      expect(results).toHaveLength(2);
      expect(results[0].id).toBe('meas-1');
      expect(results[1].id).toBe('meas-2');
    });
  });

  describe('getUnsyncedMeasurements', () => {
    it('returns only unsynced measurements ordered by timestamp', async () => {
      const m1 = makeMeasurement({ id: 'meas-1', synced: false, timestamp: '2024-01-01T10:00:10.000Z' });
      const m2 = makeMeasurement({ id: 'meas-2', synced: true, timestamp: '2024-01-01T10:00:05.000Z' });
      const m3 = makeMeasurement({ id: 'meas-3', synced: false, timestamp: '2024-01-01T10:00:00.000Z' });

      await service.saveMeasurement(m1);
      await service.saveMeasurement(m2);
      await service.saveMeasurement(m3);

      const results = await service.getUnsyncedMeasurements();
      expect(results).toHaveLength(2);
      expect(results[0].id).toBe('meas-3');
      expect(results[1].id).toBe('meas-1');
    });
  });

  describe('markAsSynced', () => {
    it('marks specified measurements as synced', async () => {
      const m1 = makeMeasurement({ id: 'meas-1', synced: false });
      const m2 = makeMeasurement({ id: 'meas-2', synced: false });

      await service.saveMeasurement(m1);
      await service.saveMeasurement(m2);

      await service.markAsSynced(['meas-1']);

      const unsynced = await service.getUnsyncedMeasurements();
      expect(unsynced).toHaveLength(1);
      expect(unsynced[0].id).toBe('meas-2');
    });
  });

  describe('saveTrip / getTrips / getTripById', () => {
    it('saves and retrieves trips', async () => {
      const trip = makeTrip();
      await service.saveTrip(trip);

      const trips = await service.getTrips();
      expect(trips).toHaveLength(1);
      expect(trips[0]).toEqual(trip);
    });

    it('retrieves a trip by id', async () => {
      const trip = makeTrip();
      await service.saveTrip(trip);

      const result = await service.getTripById('trip-1');
      expect(result).toEqual(trip);
    });

    it('returns undefined for non-existent trip', async () => {
      const result = await service.getTripById('non-existent');
      expect(result).toBeUndefined();
    });
  });

  describe('savePreferences / loadPreferences', () => {
    it('saves and loads preferences', async () => {
      const prefs: Preferences = {
        state: 'VIC',
        trainLine: 'Frankston',
        carrier: 'Telstra',
      };

      await service.savePreferences(prefs);
      const loaded = await service.loadPreferences();

      expect(loaded).toEqual(prefs);
    });

    it('returns undefined when no preferences saved', async () => {
      const loaded = await service.loadPreferences();
      expect(loaded).toBeUndefined();
    });

    it('overwrites existing preferences', async () => {
      const prefs1: Preferences = { state: 'VIC', trainLine: 'Frankston', carrier: 'Telstra' };
      const prefs2: Preferences = { state: 'NSW', trainLine: 'T1', carrier: 'Optus' };

      await service.savePreferences(prefs1);
      await service.savePreferences(prefs2);

      const loaded = await service.loadPreferences();
      expect(loaded).toEqual(prefs2);
    });
  });
});
