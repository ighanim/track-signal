import { v4 as uuidv4 } from 'uuid';
import { measurementService } from './MeasurementService';
import { cacheService } from './CacheService';
import { preferencesService } from './PreferencesService';
import type { Trip, CachedMeasurement } from '../models';

/**
 * TripController manages the lifecycle of a signal measurement trip.
 * It handles starting/stopping trips, managing measurement intervals,
 * and coordinating between preferences, measurements, and cache.
 */
export class TripController {
  private currentTrip: Trip | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private measurementCallback: ((measurement: CachedMeasurement) => void) | null = null;

  /**
   * Starts a new trip.
   * - Checks if a trip is already active (throws if so)
   * - Loads current preferences
   * - Checks location permissions (if Permissions API available)
   * - Creates a Trip record with preferences as metadata
   * - Saves trip to cache
   * - Starts measurement interval (every 10 seconds)
   */
  async startTrip(): Promise<Trip> {
    if (this.currentTrip) {
      throw new Error('A trip is already active. Stop the current trip before starting a new one.');
    }

    // Load current preferences
    const preferences = await preferencesService.loadPreferences();

    // Check location permissions if Permissions API is available
    if (navigator.permissions) {
      try {
        const permissionStatus = await navigator.permissions.query({ name: 'geolocation' });
        if (permissionStatus.state === 'denied') {
          throw new Error(
            'Location permission is denied. Please enable location access in your browser settings to start a trip.'
          );
        }
      } catch (err) {
        // If the error is our own permission denied error, re-throw it
        if (err instanceof Error && err.message.includes('Location permission is denied')) {
          throw err;
        }
        // Otherwise, Permissions API query failed — continue without blocking
      }
    }

    // Create trip record with preferences as metadata
    const trip: Trip = {
      id: uuidv4(),
      state: preferences?.state ?? '',
      trainLine: preferences?.trainLine ?? '',
      carrier: preferences?.carrier ?? '',
      startTime: new Date().toISOString(),
      endTime: null,
      status: 'active',
    };

    // Save trip to cache
    await cacheService.saveTrip(trip);

    // Set as current trip
    this.currentTrip = trip;

    // Start measurement interval (every 10 seconds)
    this.intervalId = setInterval(async () => {
      if (!this.currentTrip) return;

      try {
        const measurement = await measurementService.captureMeasurement(this.currentTrip.id);
        if (this.measurementCallback) {
          this.measurementCallback(measurement);
        }
      } catch {
        // Measurement capture failed — continue interval, will retry next tick
      }
    }, 10000);

    return trip;
  }

  /**
   * Stops the current active trip.
   * - Clears the measurement interval
   * - Updates trip with endTime and status 'completed'
   * - Saves updated trip to cache
   * - Clears internal state
   */
  async stopTrip(): Promise<Trip | null> {
    if (!this.currentTrip) {
      return null;
    }

    // Clear measurement interval
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    // Update trip record
    const completedTrip: Trip = {
      ...this.currentTrip,
      endTime: new Date().toISOString(),
      status: 'completed',
    };

    // Save updated trip to cache
    await cacheService.saveTrip(completedTrip);

    // Clear internal state
    this.currentTrip = null;

    return completedTrip;
  }

  /**
   * Returns the current active trip, or null if no trip is active.
   */
  getCurrentTrip(): Trip | null {
    return this.currentTrip;
  }

  /**
   * Returns whether a trip is currently active.
   */
  isActive(): boolean {
    return this.currentTrip !== null;
  }

  /**
   * Registers a callback that is invoked with each new measurement captured during an active trip.
   */
  onMeasurement(callback: (measurement: CachedMeasurement) => void): void {
    this.measurementCallback = callback;
  }
}

export const tripController = new TripController();
