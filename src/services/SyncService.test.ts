import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SyncService } from './SyncService';
import type { CachedMeasurement, Trip } from '../models';

// Mock ConnectivityService
const mockOnStatusChange = vi.fn();
const mockIsOnline = vi.fn(() => true);

vi.mock('./ConnectivityService', () => ({
  connectivityService: {
    isOnline: () => mockIsOnline(),
    onStatusChange: (cb: (online: boolean) => void) => mockOnStatusChange(cb),
  },
}));

// Mock CacheService
const mockGetUnsyncedMeasurements = vi.fn();
const mockMarkAsSynced = vi.fn();
const mockGetTripById = vi.fn();

vi.mock('./CacheService', () => ({
  cacheService: {
    getUnsyncedMeasurements: () => mockGetUnsyncedMeasurements(),
    markAsSynced: (ids: string[]) => mockMarkAsSynced(ids),
    getTripById: (id: string) => mockGetTripById(id),
  },
}));

function createMeasurement(overrides: Partial<CachedMeasurement> = {}): CachedMeasurement {
  return {
    id: `m-${Math.random().toString(36).slice(2)}`,
    tripId: 'trip-1',
    timestamp: new Date().toISOString(),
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
  };
}

const mockTrip: Trip = {
  id: 'trip-1',
  state: 'VIC',
  trainLine: 'Frankston',
  carrier: 'Telstra',
  startTime: '2024-01-01T08:00:00.000Z',
  endTime: null,
  status: 'active',
};

describe('SyncService', () => {
  let service: SyncService;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    mockFetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', mockFetch);

    mockGetUnsyncedMeasurements.mockResolvedValue([]);
    mockMarkAsSynced.mockResolvedValue(undefined);
    mockGetTripById.mockResolvedValue(mockTrip);
    mockIsOnline.mockReturnValue(true);
    mockOnStatusChange.mockReset();

    service = new SyncService('/api/measurements', 'test-api-key');
  });

  afterEach(() => {
    service.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('should register a status change handler on start', () => {
    service.start();
    expect(mockOnStatusChange).toHaveBeenCalledWith(expect.any(Function));
  });

  it('should return false for isSyncing initially', () => {
    expect(service.isSyncing()).toBe(false);
  });

  it('should not sync when there are no unsynced measurements', async () => {
    mockGetUnsyncedMeasurements.mockResolvedValue([]);

    await service.syncNow();

    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockMarkAsSynced).not.toHaveBeenCalled();
  });

  it('should upload unsynced measurements and mark as synced on success', async () => {
    const measurements = [
      createMeasurement({ id: 'm-1', timestamp: '2024-01-01T08:01:00.000Z' }),
      createMeasurement({ id: 'm-2', timestamp: '2024-01-01T08:02:00.000Z' }),
    ];
    mockGetUnsyncedMeasurements.mockResolvedValue(measurements);

    await service.syncNow();

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockMarkAsSynced).toHaveBeenCalledWith(['m-1', 'm-2']);
  });

  it('should POST with correct headers including x-api-key', async () => {
    const measurements = [createMeasurement({ id: 'm-1' })];
    mockGetUnsyncedMeasurements.mockResolvedValue(measurements);

    await service.syncNow();

    expect(mockFetch).toHaveBeenCalledWith(
      '/api/measurements',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': 'test-api-key',
        },
      })
    );
  });

  it('should send measurements in chronological order', async () => {
    const measurements = [
      createMeasurement({ id: 'm-2', timestamp: '2024-01-01T08:05:00.000Z' }),
      createMeasurement({ id: 'm-1', timestamp: '2024-01-01T08:01:00.000Z' }),
      createMeasurement({ id: 'm-3', timestamp: '2024-01-01T08:03:00.000Z' }),
    ];
    mockGetUnsyncedMeasurements.mockResolvedValue(measurements);

    await service.syncNow();

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    const timestamps = body.measurements.map((m: { timestamp: string }) => m.timestamp);
    expect(timestamps).toEqual([
      '2024-01-01T08:01:00.000Z',
      '2024-01-01T08:03:00.000Z',
      '2024-01-01T08:05:00.000Z',
    ]);
  });

  it('should batch measurements into groups of max 50', async () => {
    const measurements = Array.from({ length: 75 }, (_, i) =>
      createMeasurement({
        id: `m-${i}`,
        timestamp: new Date(2024, 0, 1, 8, i).toISOString(),
      })
    );
    mockGetUnsyncedMeasurements.mockResolvedValue(measurements);

    await service.syncNow();

    // 75 measurements = 2 batches (50 + 25), both for same tripId
    // Since they share the same tripId, each batch results in 1 fetch call
    expect(mockFetch).toHaveBeenCalledTimes(2);

    const firstBody = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(firstBody.measurements.length).toBe(50);

    const secondBody = JSON.parse(mockFetch.mock.calls[1][1].body);
    expect(secondBody.measurements.length).toBe(25);
  });

  it('should not mark as synced on upload failure', async () => {
    const measurements = [createMeasurement({ id: 'm-1' })];
    mockGetUnsyncedMeasurements.mockResolvedValue(measurements);
    mockFetch.mockResolvedValue({ ok: false, status: 500 });

    const syncPromise = service.syncNow();
    // Advance timers to resolve all exponential backoff sleeps
    await vi.advanceTimersByTimeAsync(60000);
    await syncPromise;

    expect(mockMarkAsSynced).not.toHaveBeenCalled();
  });

  it('should stop processing batches on failure', async () => {
    const measurements = Array.from({ length: 75 }, (_, i) =>
      createMeasurement({
        id: `m-${i}`,
        timestamp: new Date(2024, 0, 1, 8, i).toISOString(),
      })
    );
    mockGetUnsyncedMeasurements.mockResolvedValue(measurements);

    // All fetches fail
    mockFetch.mockResolvedValue({ ok: false, status: 500 });

    const syncPromise = service.syncNow();
    // Advance timers to resolve all exponential backoff sleeps
    await vi.advanceTimersByTimeAsync(60000);
    await syncPromise;

    // Should retry first batch (1 initial + 3 retries = 4 attempts), then stop
    // Second batch should never be attempted
    expect(mockFetch).toHaveBeenCalledTimes(4);
    expect(mockMarkAsSynced).not.toHaveBeenCalled();
  });

  it('should trigger sync when connectivity is restored', async () => {
    mockGetUnsyncedMeasurements.mockResolvedValue([]);
    mockIsOnline.mockReturnValue(false);

    service.start();

    // Simulate going from offline to online
    const statusHandler = mockOnStatusChange.mock.calls[0][0];
    mockIsOnline.mockReturnValue(true);
    statusHandler(true);

    // syncNow was called (even though no measurements)
    expect(mockGetUnsyncedMeasurements).toHaveBeenCalled();
  });

  it('should not trigger sync when going offline', () => {
    mockIsOnline.mockReturnValue(true);
    service.start();

    const statusHandler = mockOnStatusChange.mock.calls[0][0];
    statusHandler(false);

    // getUnsyncedMeasurements should not be called on going offline
    expect(mockGetUnsyncedMeasurements).not.toHaveBeenCalled();
  });

  it('should periodically sync when online', async () => {
    const measurements = [createMeasurement({ id: 'm-1' })];
    mockGetUnsyncedMeasurements.mockResolvedValue(measurements);
    mockIsOnline.mockReturnValue(true);

    service.start();

    await vi.advanceTimersByTimeAsync(30000);

    expect(mockGetUnsyncedMeasurements).toHaveBeenCalled();
  });

  it('should not sync periodically when offline', async () => {
    mockIsOnline.mockReturnValue(false);

    service.start();

    await vi.advanceTimersByTimeAsync(30000);

    expect(mockGetUnsyncedMeasurements).not.toHaveBeenCalled();
  });

  it('should stop periodic sync on stop()', async () => {
    mockGetUnsyncedMeasurements.mockResolvedValue([]);
    mockIsOnline.mockReturnValue(true);

    service.start();
    service.stop();

    await vi.advanceTimersByTimeAsync(60000);

    expect(mockGetUnsyncedMeasurements).not.toHaveBeenCalled();
  });

  it('should not start a new sync while one is in progress', async () => {
    let resolveSync: () => void;
    const syncPromise = new Promise<CachedMeasurement[]>((resolve) => {
      resolveSync = () => resolve([createMeasurement({ id: 'm-1' })]);
    });
    mockGetUnsyncedMeasurements.mockReturnValue(syncPromise);

    const firstSync = service.syncNow();
    expect(service.isSyncing()).toBe(true);

    // Second sync should return immediately
    await service.syncNow();

    // Resolve the first sync
    resolveSync!();
    await firstSync;

    expect(service.isSyncing()).toBe(false);
  });

  it('should strip synced flag from measurements in payload', async () => {
    const measurements = [createMeasurement({ id: 'm-1', synced: false })];
    mockGetUnsyncedMeasurements.mockResolvedValue(measurements);

    await service.syncNow();

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    for (const m of body.measurements) {
      expect(m).not.toHaveProperty('synced');
    }
  });

  it('should include trip metadata in the upload payload', async () => {
    const measurements = [createMeasurement({ id: 'm-1', tripId: 'trip-1' })];
    mockGetUnsyncedMeasurements.mockResolvedValue(measurements);

    await service.syncNow();

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.tripId).toBe('trip-1');
    expect(body.tripMetadata).toEqual(mockTrip);
  });
});
