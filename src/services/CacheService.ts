import Dexie, { type Table } from 'dexie';
import type { Trip, CachedMeasurement, Preferences } from '../models';

class TrackSignalDB extends Dexie {
  trips!: Table<Trip, string>;
  measurements!: Table<CachedMeasurement, string>;
  preferences!: Table<Preferences & { id: string }, string>;

  constructor() {
    super('TrackSignalDB');
    this.version(1).stores({
      trips: 'id, status, startTime',
      measurements: 'id, tripId, synced, [tripId+timestamp]',
      preferences: 'id',
    });
  }
}

export class CacheService {
  private db: TrackSignalDB;

  constructor() {
    this.db = new TrackSignalDB();
  }

  async saveMeasurement(measurement: CachedMeasurement): Promise<void> {
    await this.db.measurements.put(measurement);
  }

  async getMeasurementsByTrip(tripId: string): Promise<CachedMeasurement[]> {
    return this.db.measurements
      .where('[tripId+timestamp]')
      .between([tripId, Dexie.minKey], [tripId, Dexie.maxKey])
      .toArray();
  }

  async getUnsyncedMeasurements(): Promise<CachedMeasurement[]> {
    return this.db.measurements
      .filter((m) => m.synced === false)
      .sortBy('timestamp');
  }

  async markAsSynced(measurementIds: string[]): Promise<void> {
    await this.db.measurements
      .where('id')
      .anyOf(measurementIds)
      .modify({ synced: true });
  }

  async saveTrip(trip: Trip): Promise<void> {
    await this.db.trips.put(trip);
  }

  async getTrips(): Promise<Trip[]> {
    return this.db.trips.toArray();
  }

  async getTripById(tripId: string): Promise<Trip | undefined> {
    return this.db.trips.get(tripId);
  }

  async savePreferences(prefs: Preferences): Promise<void> {
    await this.db.preferences.put({ ...prefs, id: 'user-preferences' });
  }

  async loadPreferences(): Promise<Preferences | undefined> {
    const record = await this.db.preferences.get('user-preferences');
    if (!record) return undefined;
    const { id: _, ...prefs } = record;
    return prefs as Preferences;
  }
}

export const cacheService = new CacheService();
