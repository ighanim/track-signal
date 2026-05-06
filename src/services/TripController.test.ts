import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import 'fake-indexeddb/auto';

// Mock uuid to produce predictable IDs
vi.mock('uuid', () => ({
  v4: () => 'test-trip-id-1234',
}));

import { TripController } from './TripController';
import { cacheService } from './CacheService';
import { preferencesService } from './PreferencesService';

describe('TripController', () => {
  let controller: TripController;

  beforeEach(async () => {
    controller = new TripController();

    // Save some preferences for tests
    await preferencesService.savePreferences({
      state: 'VIC',
      trainLine: 'Frankston',
      carrier: 'Telstra',
    });
  });

  afterEach(async () => {
    // Stop any active trip to clean up intervals
    if (controller.isActive()) {
      await controller.stopTrip();
    }
    vi.restoreAllMocks();
  });

  describe('startTrip', () => {
    it('should create a trip with current preferences as metadata', async () => {
      const trip = await controller.startTrip();

      expect(trip.id).toBe('test-trip-id-1234');
      expect(trip.state).toBe('VIC');
      expect(trip.trainLine).toBe('Frankston');
      expect(trip.carrier).toBe('Telstra');
      expect(trip.status).toBe('active');
      expect(trip.endTime).toBeNull();
      expect(trip.startTime).toBeTruthy();
    });

    it('should save the trip to cache', async () => {
      const trip = await controller.startTrip();
      const cached = await cacheService.getTripById(trip.id);

      expect(cached).toBeDefined();
      expect(cached!.id).toBe(trip.id);
      expect(cached!.status).toBe('active');
    });

    it('should throw if a trip is already active', async () => {
      await controller.startTrip();

      await expect(controller.startTrip()).rejects.toThrow(
        'A trip is already active'
      );
    });

    it('should throw if location permission is denied', async () => {
      // Mock navigator.permissions.query to return denied
      const mockPermissions = {
        query: vi.fn().mockResolvedValue({ state: 'denied' }),
      };
      Object.defineProperty(navigator, 'permissions', {
        value: mockPermissions,
        writable: true,
        configurable: true,
      });

      await expect(controller.startTrip()).rejects.toThrow(
        'Location permission is denied'
      );
    });

    it('should use empty strings when no preferences are saved', async () => {
      // Create a fresh controller with no preferences
      const freshController = new TripController();

      // Clear preferences by saving nulls
      await preferencesService.savePreferences({
        state: null,
        trainLine: null,
        carrier: null,
      });

      const trip = await freshController.startTrip();

      expect(trip.state).toBe('');
      expect(trip.trainLine).toBe('');
      expect(trip.carrier).toBe('');

      await freshController.stopTrip();
    });
  });

  describe('stopTrip', () => {
    it('should return null if no trip is active', async () => {
      const result = await controller.stopTrip();
      expect(result).toBeNull();
    });

    it('should stop the trip and set status to completed', async () => {
      await controller.startTrip();
      const completed = await controller.stopTrip();

      expect(completed).not.toBeNull();
      expect(completed!.status).toBe('completed');
      expect(completed!.endTime).toBeTruthy();
    });

    it('should save the completed trip to cache', async () => {
      const trip = await controller.startTrip();
      await controller.stopTrip();

      const cached = await cacheService.getTripById(trip.id);
      expect(cached!.status).toBe('completed');
      expect(cached!.endTime).toBeTruthy();
    });

    it('should clear internal state after stopping', async () => {
      await controller.startTrip();
      await controller.stopTrip();

      expect(controller.isActive()).toBe(false);
      expect(controller.getCurrentTrip()).toBeNull();
    });
  });

  describe('getCurrentTrip', () => {
    it('should return null when no trip is active', () => {
      expect(controller.getCurrentTrip()).toBeNull();
    });

    it('should return the active trip', async () => {
      const trip = await controller.startTrip();
      expect(controller.getCurrentTrip()).toEqual(trip);
    });
  });

  describe('isActive', () => {
    it('should return false when no trip is active', () => {
      expect(controller.isActive()).toBe(false);
    });

    it('should return true when a trip is active', async () => {
      await controller.startTrip();
      expect(controller.isActive()).toBe(true);
    });

    it('should return false after stopping a trip', async () => {
      await controller.startTrip();
      await controller.stopTrip();
      expect(controller.isActive()).toBe(false);
    });
  });

  describe('onMeasurement', () => {
    it.todo('should call the registered callback when a measurement is captured (requires timer advancement which conflicts with IndexedDB)');
  });
});
