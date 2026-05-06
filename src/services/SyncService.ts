import { connectivityService } from './ConnectivityService';
import { cacheService } from './CacheService';
import type { CachedMeasurement, BatchUploadRequest } from '../models';

const SYNC_CONFIG = {
  maxBatchSize: 50,
  maxRetries: 3,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
  backoffMultiplier: 2,
  syncIntervalMs: 30000,
};

export class SyncService {
  private syncing = false;
  private syncIntervalId: ReturnType<typeof setInterval> | null = null;
  private apiEndpoint: string;
  private apiKey: string;
  private wasOnline = false;
  private statusChangeHandler: ((online: boolean) => void) | null = null;

  constructor(apiEndpoint = '/api/measurements', apiKey = '') {
    this.apiEndpoint = apiEndpoint;
    this.apiKey = apiKey;
  }

  start(): void {
    this.wasOnline = connectivityService.isOnline();

    this.statusChangeHandler = (online: boolean) => {
      if (online && !this.wasOnline) {
        // Connectivity restored — trigger sync
        this.syncNow();
      }
      this.wasOnline = online;
    };

    connectivityService.onStatusChange(this.statusChangeHandler);

    // Periodic sync check when online
    this.syncIntervalId = setInterval(() => {
      if (connectivityService.isOnline()) {
        this.syncNow();
      }
    }, SYNC_CONFIG.syncIntervalMs);
  }

  stop(): void {
    if (this.syncIntervalId !== null) {
      clearInterval(this.syncIntervalId);
      this.syncIntervalId = null;
    }
    this.statusChangeHandler = null;
  }

  isSyncing(): boolean {
    return this.syncing;
  }

  async syncNow(): Promise<void> {
    if (this.syncing) return;

    this.syncing = true;
    try {
      const unsyncedMeasurements = await cacheService.getUnsyncedMeasurements();

      if (unsyncedMeasurements.length === 0) {
        return;
      }

      // Sort by timestamp chronologically (ascending)
      const sorted = [...unsyncedMeasurements].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );

      // Split into batches of max 50
      const batches = this.createBatches(sorted);

      for (const batch of batches) {
        const success = await this.uploadBatchWithRetry(batch);
        if (success) {
          const ids = batch.map((m) => m.id);
          await cacheService.markAsSynced(ids);
        } else {
          // Stop processing further batches on failure; retry on next cycle
          break;
        }
      }
    } finally {
      this.syncing = false;
    }
  }

  private createBatches(measurements: CachedMeasurement[]): CachedMeasurement[][] {
    const batches: CachedMeasurement[][] = [];
    for (let i = 0; i < measurements.length; i += SYNC_CONFIG.maxBatchSize) {
      batches.push(measurements.slice(i, i + SYNC_CONFIG.maxBatchSize));
    }
    return batches;
  }

  private async uploadBatchWithRetry(batch: CachedMeasurement[]): Promise<boolean> {
    for (let attempt = 0; attempt <= SYNC_CONFIG.maxRetries; attempt++) {
      try {
        const success = await this.uploadBatch(batch);
        if (success) return true;
      } catch (error) {
        console.error(`Sync attempt ${attempt + 1} failed:`, error);
      }

      // Don't delay after the last attempt
      if (attempt < SYNC_CONFIG.maxRetries) {
        const delay = Math.min(
          SYNC_CONFIG.baseDelayMs * Math.pow(SYNC_CONFIG.backoffMultiplier, attempt),
          SYNC_CONFIG.maxDelayMs
        );
        await this.sleep(delay);
      }
    }
    return false;
  }

  private async uploadBatch(batch: CachedMeasurement[]): Promise<boolean> {
    // Group measurements by tripId for the BatchUploadRequest format
    const tripGroups = new Map<string, CachedMeasurement[]>();
    for (const measurement of batch) {
      const group = tripGroups.get(measurement.tripId) || [];
      group.push(measurement);
      tripGroups.set(measurement.tripId, group);
    }

    // Upload each trip group
    for (const [tripId, measurements] of tripGroups) {
      const trip = await cacheService.getTripById(tripId);

      const payload: BatchUploadRequest = {
        tripId,
        tripMetadata: trip ?? {
          id: tripId,
          state: '',
          trainLine: '',
          carrier: '',
          startTime: measurements[0].timestamp,
          endTime: null,
          status: 'active',
        },
        measurements: measurements.map(({ synced: _, ...m }) => m),
      };

      const response = await fetch(this.apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.error(`Batch upload failed with status ${response.status}`);
        return false;
      }
    }

    return true;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export const syncService = new SyncService();
